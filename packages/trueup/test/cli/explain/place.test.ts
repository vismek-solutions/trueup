import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { explainIn } from "../../support/explain.ts";
import { copyOfFixture, discard, fixtureAt } from "../../support/fixtures.ts";
import { messagesFor } from "../../support/report.ts";

const HOMES = fixtureAt("homes");

const BOUNDARY = "every-import-respects-its-zone-boundary";

const SIBLINGS = "no-sibling-directory-reaches-another";

const COLOCATION = "no-value-is-declared-away-from-its-only-consumer";

const LIMIT = "only claims about its imports and its place are asked here; the rest judge the file once it is written";

const under = (config: string) => async (...argv: string[]): Promise<string> =>
  (await explainIn(HOMES, argv, join(HOMES, config))).output;

const claimsIn = (output: string): readonly string[] =>
  output.split("<claims>\n").slice(1).map((block) => block.split("</claims>")[0] ?? "");

describe("a chosen place, with what the file needs and what reads it", () => {
  const explain = under("trueup.config.ts");

  it("holds when no claim about its imports stands against it", async () => {
    expect(await explain("src/api/price.ts", "--needs=src/domain/thing.ts", "--read-by=src/ui/screen.ts")).toBe(
      [
        "<answer>",
        "<paths>",
        "* src/api/price.ts",
        "</paths>",
        "<zone>api</zone>",
        "<may-reach>",
        "* api",
        "* domain",
        "</may-reach>",
        "<claims>",
        "none",
        LIMIT,
        "</claims>",
        "</answer>",
        "",
      ].join("\n"),
    );
  });

  it("names every import the boundaries would refuse, from either end, and the cycle they close", async () => {
    const output = await explain("src/domain/it.ts", "--needs=src/api/client.ts", "--read-by=src/ui/screen.ts");

    expect(claimsIn(output)).toEqual([
      [
        `* ${BOUNDARY}  src/ui/screen.ts  is ui and may not reach domain: it from src/domain/it.ts`,
        `* ${BOUNDARY}  src/domain/it.ts  is domain and may not reach api: * from src/api/client.ts`,
        "* no-zones-form-a-cycle  zones api and domain form an import cycle",
        LIMIT,
        "",
      ].join("\n"),
    ]);
  });

  it("judges each path of one call on its own, with readers that are not written yet", async () => {
    const output = await explain("src/api/it.ts", "src/domain/it.ts", "--read-by=src/ui/cart/page.ts");

    expect(claimsIn(output)).toEqual([
      `none\n${LIMIT}\n`,
      `* ${BOUNDARY}  src/ui/cart/page.ts  is ui and may not reach domain: it from src/domain/it.ts\n${LIMIT}\n`,
    ]);
  });

  it("says only that no zone governs a path outside every zone", async () => {
    const output = await explain("lib/it.ts", "--read-by=src/ui/screen.ts");

    expect(output).toContain("* lib/it.ts");
    expect(claimsIn(output)).toEqual([]);
  });
});

describe("a chosen place under the claims that count readers", () => {
  const apart = under("apart.config.ts");

  it("says what the check says once the file is written", async () => {
    const said = await apart("src/api/it.ts", "--needs=src/api/client.ts", "--read-by=src/ui/screen.ts");
    const written = copyOfFixture("homes");
    try {
      const importing = (name: string, from: string, own: string): string =>
        `import { ${name} } from "${from}";\n\nexport const ${own} = (): string => ${name}();\n`;
      writeFileSync(join(written, "src/api/it.ts"), importing("fetched", "./client.js", "it"));
      writeFileSync(join(written, "src/ui/screen.ts"), importing("it", "../api/it.js", "screen"));
      const reported = async (claim: string, about: string): Promise<string> =>
        (await messagesFor(join(written, "apart.config.ts"), claim))
          .split(" · ")
          .find((message) => message.includes(about)) ?? "";

      const siblings = await reported(SIBLINGS, "it from ");
      const away = await reported(COLOCATION, "declares it,");
      expect(claimsIn(said)).toEqual([
        [
          `* ${SIBLINGS}  src/ui/screen.ts  ${siblings}`,
          `* ${COLOCATION}  src/api/it.ts  ${away}`,
          LIMIT,
          "",
        ].join("\n"),
      ]);
      expect(away).toContain("declares it, used only by src/ui/screen.ts");
      expect(siblings).toContain("is ui and may not reach sibling api");
    } finally {
      discard(written);
    }
  });

  it("asks about a new value in a file that is there already, and leaves out what stood before", async () => {
    const output = await apart("src/api/client.ts", "--read-by=src/ui/screen.ts");

    expect(claimsIn(output)).toEqual([
      [
        `* ${SIBLINGS}  src/ui/screen.ts  is ui and may not reach sibling api: it from src/api/client.ts`,
        `* ${COLOCATION}  src/api/client.ts  declares it, used only by src/ui/screen.ts`,
        LIMIT,
        "",
      ].join("\n"),
    ]);
  });

  it("names an internal that a test would reach, once the rulebook asks for that", async () => {
    const output = await under("tested.config.ts")("src/domain/it.ts", "--read-by=src/domain/thing.ts,src/ui/screen.ts");

    expect(claimsIn(output)).toEqual([
      `* no-test-reaches-an-internal  src/ui/screen.ts  reaches it, an internal of src/domain/it.ts that only src/domain/thing.ts calls\n${LIMIT}\n`,
    ]);
  });
});

describe("a folder offered for a new file", () => {
  const features = under("features.config.ts");

  it("is not one that a rule about folders refuses, and the answer names the rule and its guide", async () => {
    expect(await under("apart.config.ts")("--needs=src/api/client.ts", "--read-by=src/ui/screen.ts")).toContain(
      [
        "<may-live>",
        "nowhere",
        "every zone that may hold it is reported below, so something around it has to change first",
        `trueup docs ${SIBLINGS} says how`,
        "</may-live>",
        "<reported>",
        `* api: ${COLOCATION}  declares it, used only by src/ui/screen.ts, so the file is in the wrong directory rather than the declaration`,
        `* ui: ${SIBLINGS}  is ui and may not reach sibling api: * from src/api/client.ts`,
        "</reported>",
      ].join("\n"),
    );
  });

  it("holds when it is asked about, although another folder of its zone does not", async () => {
    const readByStore = "--read-by=src/store/db.ts";

    expect(await features(readByStore)).toContain("<may-live>\n* features, at src/store\n</may-live>");
    expect(claimsIn(await features("src/store/it.ts", readByStore))).toEqual([`none\n${LIMIT}\n`]);
    expect(claimsIn(await features("src/ui/it.ts", readByStore))[0]).toContain(`* ${SIBLINGS}  src/store/db.ts`);
  });

  it("is judged by the pattern of its zone while that zone has no file", async () => {
    const readByStore = "--read-by=src/store/db.ts";
    const kept = `${SIBLINGS}  src/store/db.ts  is store and may not reach sibling mail: it from src/mail/new-file.ts`;

    expect(await features(readByStore)).toContain(`* mail: ${kept}\n`);
    expect(claimsIn(await features("src/mail/it.ts", readByStore))[0]).toContain(`* ${SIBLINGS}  src/store/db.ts`);
  });

  it("is not loose beside the folders that a rule keeps apart", async () => {
    const needsDomain = "--needs=src/domain/thing.ts";
    const loose = "no-file-sits-loose-beside-a-group  sits beside the siblings `src/*` rather than in one of them";

    expect(await features(needsDomain)).toContain(`* entry: ${loose}\n`);
    expect(claimsIn(await features("src/it.ts", needsDomain))[0]).toContain(`* ${loose.replace("  ", "  src/it.ts  ")}\n`);
  });

  it("closes no cycle that only the real imports show, in a zone without files either", async () => {
    const output = await features("--needs=src/ui/screen.ts", "--read-by=src/domain/thing.ts");

    expect(output).toContain("trueup docs no-zones-form-a-cycle says how");
    expect(output).toContain("* features and core: no-zones-form-a-cycle  zones core and features form an import cycle");
    expect(output).toContain("* mail: no-zones-form-a-cycle  zones core, features and mail form an import cycle");
  });

  it("does not let a test reach an internal, once the rulebook asks for that", async () => {
    const tested = under("tested.config.ts");
    const readers = "--read-by=src/api/client.ts,src/ui/screen.ts";

    expect(await tested(readers)).toContain("<may-live>\n* domain, at src/domain\n</may-live>");
    expect(claimsIn(await tested("src/api/it.ts", readers))[0]).toContain("* no-test-reaches-an-internal  src/ui/screen.ts");
  });

  it("gives the reason of the folder that comes closest when a zone has none that holds", async () => {
    const output = await features("--needs=src/store/db.ts", "--read-by=src/store/adapters/pg.ts,src/ui/screen.ts");

    expect(output).toContain(`* features: ${SIBLINGS}  src/ui/screen.ts  is ui and may not reach sibling store: it from src/store/`);
  });
});
