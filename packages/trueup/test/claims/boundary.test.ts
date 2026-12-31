import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureAt } from "../support/fixtures.ts";
import { guidanceIn, messagesIn } from "../support/report.ts";
import type { BoundaryRule } from "../../src/claims/boundary.ts";
import { check } from "../../src/main.ts";
import type { Finding } from "../../src/report/model.ts";

const ROOT = fixtureAt("boundary");

const ZONES = [
  { name: "warrants", patterns: ["shared/warrants.ts"] },
  { name: "shared", patterns: ["shared/**"] },
  { name: "components", patterns: ["components/**"] },
  { name: "reaching", patterns: ["reaching/**"] },
];

const boundaryFindings = async (
  rule: BoundaryRule,
  overlay?: ReadonlyMap<string, string>,
): Promise<readonly Finding[]> => {
  const report = await check({ root: ROOT, zones: ZONES, boundaries: [rule], overlay });
  return (
    report.claims.find((claim) => claim.claim === "every-import-respects-its-zone-boundary")?.findings ?? []
  );
};

describe("a boundary crossed through a barrel", () => {
  it("is seen when the edge is anchored on the declaring file", async () => {
    const findings = await boundaryFindings({ from: "components", allow: ["shared"] });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain("Warrant");
    expect(findings[0]?.message).toContain("shared/warrants.ts through shared/index.ts");
  });

  it("is invisible when the edge is anchored on the module the specifier named", async () => {
    expect(
      await boundaryFindings({ from: "components", allow: ["shared"], anchor: "imported-module" }),
    ).toEqual([]);
  });

  it("does not flag a sibling symbol that the same barrel re-exports", async () => {
    const findings = await boundaryFindings({ from: "components", allow: ["shared"] });

    expect(findings.map((finding) => finding.message).join()).not.toContain("other");
  });

  it("can be told to ignore a type-only import", async () => {
    expect(await boundaryFindings({ from: "components", allow: ["shared"], ignoreTypeOnly: true })).toEqual(
      [],
    );
  });

  it("says nothing when the origin zone has no rule", async () => {
    expect(await boundaryFindings({ from: "shared", allow: ["warrants"] })).toEqual([]);
  });
});

describe("a boundary crossed by something other than a plain named import", () => {
  const messages = async (): Promise<readonly string[]> =>
    (await boundaryFindings({ from: "reaching", allow: [] })).map((finding) => finding.message);

  it("is crossed by taking the whole module, which lands in the module's own zone", async () => {
    expect(await messages()).toContain("is reaching and may not reach warrants: * from shared/warrants.ts");
  });

  it("is crossed by asking for a name the module never exported", async () => {
    expect(await messages()).toContain(
      "is reaching and may not reach warrants: absent from shared/warrants.ts",
    );
  });
});

describe("a boundary crossed by a file that holds nothing of what it reaches", () => {
  const DOOR = join(ROOT, "reaching/door.ts");

  const saidOf = async (line: string, rule: Partial<BoundaryRule> = {}): Promise<readonly string[]> => {
    const overlay = new Map([[DOOR, `${line}\n`]]);
    const findings = await boundaryFindings({ from: "reaching", allow: [], ...rule }, overlay);
    return findings.filter((finding) => finding.file === DOOR).map((finding) => finding.message);
  };

  it("is crossed by passing code on, whichever way the export is written", async () => {
    const named = "is reaching and may not reach shared: other from shared/other.ts";
    const whole = "is reaching and may not reach shared: * from shared/other.ts";

    expect(await saidOf('export { other } from "../shared/other.js";')).toEqual([named]);
    expect(await saidOf('export { other as renamed } from "../shared/other.js";')).toEqual([named]);
    expect(await saidOf('export * from "../shared/other.js";')).toEqual([whole]);
    expect(await saidOf('export * as all from "../shared/other.js";')).toEqual([whole]);
  });

  it("is crossed by an import that names nothing, since the module still runs", async () => {
    const whole = "is reaching and may not reach shared: * from shared/other.ts";

    expect(await saidOf('import "../shared/other.js";')).toEqual([whole]);
    expect(await saidOf('import {} from "../shared/other.js";')).toEqual([whole]);
  });

  it("is crossed by a type that names its module, and by a require assignment", async () => {
    const typed = 'export type Own = import("../shared/warrants.js").Warrant;';

    expect(await saidOf(typed)).toEqual([
      "is reaching and may not reach warrants: Warrant from shared/warrants.ts",
    ]);
    expect(await saidOf(typed, { ignoreTypeOnly: true })).toEqual([]);
    expect(await saidOf('import other = require("../shared/other.js");')).toEqual([
      "is reaching and may not reach shared: * from shared/other.ts",
    ]);
  });

  it("is crossed by a plain call to require, wherever in the file it stands", async () => {
    const whole = "is reaching and may not reach shared: * from shared/other.ts";

    expect(await saidOf('const { other } = require("../shared/other.js");')).toEqual([whole]);
    expect(await saidOf('export const late = () => require("../shared/other");')).toEqual([whole]);
    expect(await saidOf('const other = require("../shared/other.js");', { allow: ["shared"] })).toEqual([]);
  });

  it("is judged by the file that declares a name passed on through a barrel, as an import is", async () => {
    const line = 'export { warrantKinds } from "../shared/index.js";';

    expect(await saidOf(line, { allow: ["shared"] })).toEqual([
      "is reaching and may not reach warrants: warrantKinds from shared/warrants.ts through shared/index.ts",
    ]);
    expect(await saidOf(line, { allow: ["shared"], anchor: "imported-module" })).toEqual([]);
  });

  it("lets a type be passed on where the rule ignores types", async () => {
    const line = 'export type { Warrant } from "../shared/warrants.js";';

    expect(await saidOf(line)).toHaveLength(1);
    expect(await saidOf(line, { ignoreTypeOnly: true })).toEqual([]);
  });
});

describe("two rules for one zone", () => {
  it("reports a breached edge once, not once per rule", async () => {
    const report = await check({
      root: ROOT,
      zones: ZONES,
      boundaries: [
        { from: "components", allow: ["shared"] },
        { from: "components", allow: [] },
      ],
    });

    const findings =
      report.claims.find((claim) => claim.claim === "every-import-respects-its-zone-boundary")?.findings ??
      [];
    const warrants = findings.filter((finding) => finding.message.includes("Warrant"));

    expect(warrants).toHaveLength(1);
  });
});

describe("rule validation", () => {
  const PACKAGES = [
    { name: "web/ui", patterns: ["components/**"] },
    { name: "prices/api", patterns: ["shared/**"] },
  ];

  const undeclaredIn = async (zones: typeof ZONES, from: string, allow: string) => {
    const report = await check({ root: ROOT, zones, boundaries: [{ from, allow: [allow] }] });
    const claim = "every-rule-names-a-declared-zone";
    return { messages: messagesIn(report, claim), guidance: guidanceIn(report, claim) };
  };

  it("rejects a rule naming a zone that was never declared", async () => {
    const { messages, guidance } = await undeclaredIn(ZONES, "components", "typo");

    expect(messages).toEqual([expect.stringContaining("names zone typo, which is not declared")]);
    expect(guidance).not.toContain("another package");
  });

  it("points at the allow list of the package when the missing name belongs to another package", async () => {
    const guidanceFor = async (allow: string) => (await undeclaredIn(PACKAGES, "web/ui", allow)).guidance;

    expect(await guidanceFor("web/prices")).toContain("list it under `allow` at the top of the package's config");
    expect(await guidanceFor("web/prices/api")).toContain("another package");
    expect(await guidanceFor("web/price")).not.toContain("another package");
    expect(await guidanceFor("prices")).not.toContain("another package");
  });
});
