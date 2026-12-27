import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureAt } from "../../support/fixtures.ts";
import { claimIn, messagesIn } from "../../support/report.ts";
import type { IsolationRule } from "../../../src/claims/isolation/siblings.ts";
import { check } from "../../../src/main.ts";
import type { Report } from "../../../src/report/model.ts";

const PLACEMENT = "no-value-is-declared-away-from-its-only-consumer";
const LAYERED = fixtureAt("layered");
const WHOLE_FILE = ", so the file is in the wrong directory rather than the declaration";
const ISLANDS: readonly IsolationRule[] = [{ siblings: "src/routes/*" }];

const layeredReport = (
  shared: boolean,
  isolate: readonly IsolationRule[] = [],
  overlay?: ReadonlyMap<string, string>,
): Promise<Report> =>
  check({
    root: LAYERED,
    colocation: true,
    isolate,
    overlay,
    zones: [
      { name: "components", patterns: ["src/components/**"], shared },
      { name: "routes", patterns: ["src/routes/**"] },
    ],
  });

const layered = async (shared: boolean, isolate: readonly IsolationRule[] = []): Promise<readonly string[]> =>
  claimIn(await layeredReport(shared, isolate), PLACEMENT)?.findings.map((finding) => finding.message) ?? [];

describe("a value read by siblings that may not reach each other", () => {
  const about = async (name: string, isolate: readonly IsolationRule[]): Promise<readonly string[]> =>
    (await layered(false, isolate)).filter((message) => message.includes(name));

  it("asks for the move again once one of the readers is a sibling the others may reach", async () => {
    const moved = [`declares renderButton, used only by routes (2 files)${WHOLE_FILE}`];

    expect(await about("renderButton", [{ siblings: "src/routes/*", except: ["home"] }])).toEqual(moved);
    expect(
      await about("renderButton", [
        { siblings: "src/routes/*", except: ["about", { shared: "home", allow: [] }] },
      ]),
    ).toEqual(moved);
  });

  it("keeps saying so when the shared readers are themselves kept from each other", async () => {
    const except = ["home", "about"].map((shared) => ({ shared, allow: [shared] }));

    expect(await about("renderButton", [{ siblings: "src/routes/*", except }])).toEqual([
      "declares renderButton, used only by routes (2 files), which `src/routes/*` keeps apart",
    ]);
  });

  it("names the rule that keeps them apart, whichever of the rules it is", async () => {
    const isolate = [...ISLANDS, { siblings: "src/routes/users/*" }];

    expect(await about("renderUserCard", isolate)).toEqual([
      "declares renderUserCard, used only by routes (2 files), which `src/routes/users/*` keeps apart",
    ]);
  });

  it("sends each export to its own sibling when no single one reads the whole file", async () => {
    expect([...(await about("renderPair", [{ siblings: "src/routes/users/*" }]))].sort()).toEqual([
      "declares renderPairFoot, used only by src/routes/users/detail/row.ts",
      "declares renderPairHead, used only by src/routes/users/list/page.ts",
    ]);
  });

  const reportWith = async (name: string, files: Readonly<Record<string, string>>) => {
    const overlay = new Map(Object.entries(files).map(([path, text]) => [join(LAYERED, path), text]));
    const claim = claimIn(await layeredReport(false, ISLANDS, overlay), PLACEMENT);
    const found = claim?.findings.filter(({ file }) => file?.endsWith(name)) ?? [];

    return { messages: found.map(({ message }) => message).sort(), guidance: claim?.guidance };
  };

  it("reports a file once when every export of it is read from both sides", async () => {
    const both = 'import { renderPairFoot, renderPairHead } from "../../components/pair.ts";\n';
    const files = { "src/routes/about/page.ts": both, "src/routes/home/page.ts": both };

    expect((await reportWith("pair.ts", files)).messages).toEqual([
      "declares 2 exports, all used only by routes (4 files), which `src/routes/*` keeps apart",
    ]);
  });

  it("names each export on its own when only one of them is read from both sides", async () => {
    const files = {
      "src/routes/about/page.ts": 'import { renderPairHead } from "../../components/pair.ts";\n',
    };

    expect((await reportWith("pair.ts", files)).messages).toEqual([
      "declares renderPairFoot, used only by src/routes/users/detail/row.ts",
      "declares renderPairHead, used only by routes (2 files), which `src/routes/*` keeps apart",
    ]);
  });

  it("asks for the move when the other readers sit beside the siblings, since those may reach any of them", async () => {
    const files = { "src/routes/home/page.ts": 'import { renderChip } from "../../components/chip.ts";\n' };

    expect((await reportWith("chip.ts", files)).messages).toEqual([
      `declares renderChip, used only by routes (3 files)${WHOLE_FILE}`,
    ]);
  });

  it("sends no reader the value when its own zone reads it too, since none can hold it", async () => {
    const files = {
      "src/components/badge.ts":
        'import { renderButton } from "./button.ts";\nimport { renderLayout } from "./layout.ts";\n',
    };
    const { messages, guidance } = await reportWith("button.ts", files);

    expect(messages).toEqual([
      "declares renderButton, used outside its zone only by routes (2 files), which `src/routes/*` keeps apart, and inside its zone as well",
    ]);
    expect(guidance).toContain("`... which <siblings> keeps apart`");
    expect(guidance).not.toContain("dissolving the value into the outside consumer");
    expect(guidance).not.toContain("A list under the finding names what each reader imports");
  });

  it("names both setups that hold such a value, and only where one is reported", async () => {
    const guidance = async (isolate: readonly IsolationRule[]): Promise<string> =>
      claimIn(await layeredReport(false, isolate), PLACEMENT)?.guidance ?? "";
    const branch = "`... which <siblings> keeps apart`";

    expect(await guidance(ISLANDS)).toContain(branch);
    expect(await guidance(ISLANDS)).toContain("mark that zone `shared`");
    expect(await guidance(ISLANDS)).toContain("a sibling that `except` shares");
    expect(await guidance([])).not.toContain(branch);
  });
});

describe("a layer written to serve the layer above it", () => {
  it("reports every declaration while the zone has not said so", async () => {
    expect(await layered(false, ISLANDS)).toEqual([
      `declares renderBadge, used only by src/routes/home/page.ts${WHOLE_FILE}`,
      "declares renderButton, used only by routes (2 files), which `src/routes/*` keeps apart",
      `declares renderChip, used only by routes (2 files)${WHOLE_FILE}`,
      "declares renderLayout, used only by routes (3 files), which `src/routes/*` keeps apart",
      "declares 2 exports, all used only by routes (2 files), so the file is in the wrong directory rather than the declarations",
      `declares renderUserCard, used only by routes (2 files)${WHOLE_FILE}`,
    ]);
  });

  it("says nothing about a declaration two islands of the consumer read", async () => {
    expect((await layered(true, ISLANDS)).join()).not.toContain("renderButton");
    expect((await layered(true, ISLANDS)).join()).not.toContain("renderLayout");
  });

  it("names the island rather than the zone when every reader sits in one", async () => {
    expect(await layered(true, ISLANDS)).toContain(
      `declares renderUserCard, used only by src/routes/users (2 files)${WHOLE_FILE}`,
    );
  });

  it("names the file itself when the island holding the readers holds one", async () => {
    expect(await layered(true, ISLANDS)).toContain(
      `declares renderBadge, used only by src/routes/home/page.ts${WHOLE_FILE}`,
    );
  });

  it("calls the file misplaced when every export of it goes to one island", async () => {
    expect(await layered(true, ISLANDS)).toContain(
      "declares 2 exports, all used only by src/routes/users (2 files), so the file is in the wrong directory rather than the declarations",
    );
  });

  it("counts a file no rule groups as a part of its own, rather than lumping such files together", async () => {
    expect((await layered(true, ISLANDS)).join()).not.toContain("renderChip");
  });

  it("falls to counting files when no rule groups the readers", async () => {
    expect((await layered(true)).join()).not.toContain("renderUserCard");
    expect(await layered(true)).toContain(
      `declares renderBadge, used only by src/routes/home/page.ts${WHOLE_FILE}`,
    );
  });

  it("keeps a file's exports apart when they go to different parts, since no one move holds them", async () => {
    const about = (await layered(true)).filter((message) => message.includes("renderPair"));

    expect([...about].sort()).toEqual([
      "declares renderPairFoot, used only by src/routes/users/detail/row.ts",
      "declares renderPairHead, used only by src/routes/users/list/page.ts",
    ]);
  });

  it("says nothing about a value the layer reads itself, since no part can hold it for the layer", async () => {
    const overlay = new Map([
      [
        join(LAYERED, "src/components/badge.ts"),
        'import { renderUserCard } from "./user-card.ts";\n\nexport const renderBadge = (count: number): string => renderUserCard(String(count));\n',
      ],
    ]);
    const about = async (shared: boolean): Promise<readonly string[]> =>
      messagesIn(await layeredReport(shared, ISLANDS, overlay), PLACEMENT).filter((message) =>
        message.includes("renderUserCard"),
      );

    expect(await about(true)).toEqual([]);
    expect(await about(false)).toEqual([
      "declares renderUserCard, used outside its zone only by routes (2 files), and inside its zone as well",
    ]);
  });

  it("says nothing about a value that a neighbour in its file reads, unless that neighbour moves too", async () => {
    const label = `export const renderLabel = (label: string): string => \`<i>\${label}</i>\`;\n`;
    const button = (inner: string): string =>
      `export const renderButton = (label: string): string => \`<button>\${${inner}}</button>\`;\n`;
    const frame = `export const renderFrame = (label: string): string => renderLabel(\`[\${label}]\`);\n`;
    const reads = (names: string): string => `import { ${names} } from "../../components/button.ts";\n`;

    const about = async (shared: boolean, text: string): Promise<readonly string[]> => {
      const files = {
        "src/components/button.ts": label + text,
        "src/routes/home/page.ts": reads("renderButton, renderFrame, renderLabel"),
      };
      const overlay = new Map(Object.entries(files).map(([path, written]) => [join(LAYERED, path), written]));
      const messages = messagesIn(await layeredReport(shared, ISLANDS, overlay), PLACEMENT);
      return messages.filter((message) => message.includes("renderLabel")).sort();
    };
    const kept = "declares renderLabel, used only by src/routes/home/page.ts, and by this file as well";

    expect(await about(true, button("renderLabel(label)"))).toEqual([]);
    expect(await about(true, button("label") + frame)).toEqual([kept]);
    expect(await about(false, button("renderLabel(label)"))).toEqual([kept]);
  });

  it("tells the reader the consumer named is a part, so a second part would have closed it", async () => {
    expect(claimIn(await layeredReport(true, ISLANDS), PLACEMENT)?.guidance).toContain(
      "The consumer named is a directory or a file",
    );
  });

  it("leaves that branch out for a zone that never said it serves one layer", async () => {
    expect(claimIn(await layeredReport(false, ISLANDS), PLACEMENT)?.guidance).not.toContain(
      "The consumer named is a directory or a file",
    );
  });

  it("names declaring a zone shared as the move that hides a finding rather than fixing it", async () => {
    expect(claimIn(await layeredReport(false, ISLANDS), PLACEMENT)?.guidance).toContain(
      "only to silence a single helper. That is right when the whole zone is a layer written to serve",
    );
  });
});
