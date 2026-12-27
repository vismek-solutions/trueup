import { describe, expect, it } from "vitest";
import { fixtureAt } from "../../support/fixtures.ts";
import { findingsIn, messagesIn } from "../../support/report.ts";
import { check } from "../../../src/main.ts";
import type { Report } from "../../../src/report/model.ts";

const ROOT = fixtureAt("copied");
const CLAIM = "no-declaration-is-written-twice";
const SHARED_DECLARATION = 80;
const SHARED = "declares label, which is written the same way in src/notice.ts";

const runWith = (duplication?: number): Promise<Report> =>
  check({
    root: ROOT,
    zones: [{ name: "app", patterns: ["src/**"] }],
    ...(duplication === undefined ? {} : { duplication }),
  });

const guidanceIn = ({ claims }: Report): string => claims.find(({ claim }) => claim === CLAIM)?.guidance ?? "";

describe("finding the same declaration written twice", () => {
  it("says nothing until a size is set", async () => {
    expect((await runWith()).claims.find((claim) => claim.claim === CLAIM)).toBeUndefined();
  });

  it("names every file holding a copy, and the others it matches", async () => {
    const reported = messagesIn(await runWith(40), CLAIM);

    expect(reported).toContain("declares slugify, which is written the same way in src/three.ts, src/two.ts");
    expect(reported).toContain("declares slugify, which is written the same way in src/one.ts, src/three.ts");
  });

  it("matches a copy that was renamed, since the name is not part of the comparison", async () => {
    expect(messagesIn(await runWith(40), CLAIM)).toContain(
      "declares toSlug, which is written the same way in src/one.ts, src/two.ts",
    );
  });

  it("reports a copy that appears in exactly two files", async () => {
    expect(messagesIn(await runWith(40), CLAIM)).toContain(SHARED);
  });

  it("matches a copy written over more lines, since a run of whitespace counts as one space", async () => {
    expect(messagesIn(await runWith(40), CLAIM)).toContain(
      "declares headers, which is written the same way in src/mirror.ts",
    );
  });

  it("matches a copy a formatter wrapped one item per line, with the trailing comma it adds", async () => {
    const report = await check({
      root: ROOT,
      zones: [{ name: "app", patterns: ["src/**"] }],
      duplication: 40,
      overlay: new Map([
        [`${ROOT}/src/flat.ts`, 'export const tiers = ["bronze", "silver", "gold", "platinum"];\n'],
        [`${ROOT}/src/wrapped.ts`, 'export const tiers = [\n  "bronze",\n  "silver",\n  "gold",\n  "platinum",\n];\n'],
      ]),
    });

    expect(messagesIn(report, CLAIM)).toContain("declares tiers, which is written the same way in src/wrapped.ts");
  });

  it("keeps the space that tells two texts apart, rather than deleting it", async () => {
    expect(messagesIn(await runWith(40), CLAIM).some((message) => message.includes("heading"))).toBe(false);
  });

  it("ignores a declaration shorter than the size given", async () => {
    expect(messagesIn(await runWith(400), CLAIM)).toEqual([]);
  });

  it("keeps a declaration exactly as long as the size given", async () => {
    expect(messagesIn(await runWith(SHARED_DECLARATION), CLAIM)).toContain(SHARED);
  });

  it("measures the declaration without the space in front of it", async () => {
    expect(messagesIn(await runWith(SHARED_DECLARATION + 1), CLAIM)).not.toContain(SHARED);
  });

  it("orders the copies by what was written, not by where it was found", async () => {
    expect(messagesIn(await runWith(40), CLAIM)).toEqual([
      SHARED,
      "declares notice, which is written the same way in src/label.ts",
      "declares slugify, which is written the same way in src/three.ts, src/two.ts",
      "declares toSlug, which is written the same way in src/one.ts, src/two.ts",
      "declares slugify, which is written the same way in src/one.ts, src/three.ts",
      "declares headers, which is written the same way in src/mirror.ts",
      "declares headers, which is written the same way in src/gateway.ts",
    ]);
  });

  it("leaves a declaration that only looks similar alone", async () => {
    expect(messagesIn(await runWith(40), CLAIM).some((message) => message.includes("different"))).toBe(false);
  });

  it("points at the declaration rather than the top of the file", async () => {
    expect(findingsIn(await runWith(40), CLAIM)[0]?.start).toBeGreaterThan(0);
  });

  it("tells the reader to keep one and delete the rest", async () => {
    const guidance = guidanceIn(await runWith(40));

    expect(guidance).toContain("Do this:\n- Keep one copy where every caller may reach it, and delete the rest.");
  });

  const across = (copy: string, files: readonly string[]): Promise<Report> =>
    check({
      root: ROOT,
      zones: [
        { name: "app", patterns: ["src/**"] },
        { name: "tests", patterns: ["test/**"], role: "tests" },
      ],
      duplication: 40,
      overlay: new Map(files.map((file) => [`${ROOT}/${file}`, copy])),
    });

  it("tells a test to write its expected value out rather than import what it checks", async () => {
    const copy = 'const fingerprint = (key: string) => createHash("sha256").update(key).digest("hex");\n';
    const said = async (...files: string[]): Promise<string> => guidanceIn(await across(copy, files));

    expect(await said("src/keys.ts", "test/keys.test.ts")).toContain(
      "Do this:\n- A copy in a test and one in the code: never import it to work out an expected value,",
    );
    expect(await said("test/keys.test.ts", "test/door.test.ts")).not.toContain("A copy in a test");
  });

  it("lets a test keep its expected value in a constant, and compares such constants only with each other", async () => {
    const copy = 'const REFUSED = "The door stays shut, because this key was handed back last week.";\n';
    const said = async (...files: string[]): Promise<readonly string[]> =>
      messagesIn(await across(copy, files), CLAIM).filter((message) => message.includes("REFUSED"));

    expect(await said("src/door.ts", "test/door.test.ts")).toEqual([]);
    expect(await said("src/door.ts", "src/keys.ts", "test/door.test.ts")).toEqual([
      "declares REFUSED, which is written the same way in src/keys.ts",
      "declares REFUSED, which is written the same way in src/door.ts",
    ]);
    expect(await said("src/door.ts", "test/door.test.ts", "test/keys.test.ts")).toEqual([
      "declares REFUSED, which is written the same way in test/keys.test.ts",
      "declares REFUSED, which is written the same way in test/door.test.ts",
    ]);
  });
});
