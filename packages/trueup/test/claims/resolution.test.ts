import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { check } from "../../src/main.ts";
import type { Report } from "../../src/report/model.ts";
import { fixtureAt } from "../support/fixtures.ts";
import { claimIn, findingsIn, messagesIn } from "../support/report.ts";

const REACHED = "the-analysis-reached-files";
const RESOLVES = "every-import-resolves";
const EXPORTED = "every-imported-name-is-exported";
const UNAMBIGUOUS = "every-imported-name-is-unambiguous";

const over = (fixture: string): Promise<Report> =>
  check({ root: fixtureAt(fixture), zones: [{ name: "all", patterns: ["**"] }] });

describe("an import that resolves to no file", () => {
  it("names the specifier and what the resolver said about it", async () => {
    expect(messagesIn(await over("unresolved"), RESOLVES)).toEqual([
      "imports ./nowhere.js, which does not resolve (Cannot find module './nowhere.js')",
      "imports ./also-nowhere.css, which does not resolve (Cannot find module './also-nowhere.css')",
    ]);
  });

  it("reports a bare side-effect import too, which brings in a file just the same", async () => {
    expect(messagesIn(await over("unresolved"), RESOLVES).join()).toContain("also-nowhere.css");
  });

  it("points at the importing file, since that is where the specifier is written", async () => {
    const findings = findingsIn(await over("unresolved"), RESOLVES);

    expect(findings[0]?.file).toBe(join(fixtureAt("unresolved"), "consumer.ts"));
  });

  it("carries the position of each import, so two on one file are told apart", async () => {
    const starts = findingsIn(await over("unresolved"), RESOLVES).map((finding) => finding.start);

    expect(new Set(starts).size).toBe(starts.length);
  });

  it("fails rather than warns, since a rule that cannot see an edge passes it in silence", async () => {
    expect(
      findingsIn(await over("unresolved"), RESOLVES).every((finding) => finding.severity === "error"),
    ).toBe(true);
  });
});

describe("an imported name the module does not export", () => {
  it("names the imported name and the module it asked", async () => {
    expect(messagesIn(await over("barrel"), EXPORTED)).toEqual([
      "imports default from ./index.js, which does not export it",
      "imports absent from ./index.js, which does not export it",
    ]);
  });

  it("says nothing about the names that barrel does re-export, however far they travelled", async () => {
    const said = messagesIn(await over("barrel"), EXPORTED).join();

    expect(said).not.toContain(" one ");
    expect(said).not.toContain(" uno ");
    expect(said).not.toContain(" beta ");
  });

  it("reports a missing default separately from a missing named export", async () => {
    expect(findingsIn(await over("barrel"), EXPORTED)).toHaveLength(2);
  });
});

describe("a file that passes on what is not there", () => {
  const passing = async (text: string, claim: string): Promise<readonly string[]> => {
    const door = join(fixtureAt("barrel"), "door.ts");
    const report = await check({
      root: fixtureAt("barrel"),
      zones: [{ name: "all", patterns: ["**"] }],
      overlay: new Map([[door, text]]),
    });
    return findingsIn(report, claim)
      .filter((finding) => finding.file === door)
      .map((finding) => finding.message);
  };

  it("is reported once for a file that does not exist, however many names it passes on", async () => {
    const missing = ["imports ./nowhere.js, which does not resolve (Cannot find module './nowhere.js')"];

    expect(await passing('export * from "./nowhere.js";\n', RESOLVES)).toEqual(missing);
    expect(await passing('export { one, two } from "./nowhere.js";\n', RESOLVES)).toEqual(missing);
  });

  it("stays quiet about a plain require, which is how a package that may be missing is loaded", async () => {
    expect(await passing('try {\n  require("no-such-package");\n} catch {}\n', RESOLVES)).toEqual([]);
    expect(await passing('const late = await import("no-such-package");\n', RESOLVES)).toHaveLength(1);
  });

  it("is reported where it passes the name on, before any other file imports it", async () => {
    expect(await passing('export { gone, one } from "./alpha.js";\n', EXPORTED)).toEqual([
      "imports gone from ./alpha.js, which does not export it",
    ]);
  });
});

describe("a name two star re-exports both supply", () => {
  it("says which module was asked and that more than one answered", async () => {
    expect(messagesIn(await over("ambiguous"), UNAMBIGUOUS)).toEqual([
      "imports shared from ./index.js, which re-exports it from more than one module",
    ]);
  });

  it("keeps that apart from a name nothing exports, which is a different fault", async () => {
    expect(messagesIn(await over("ambiguous"), EXPORTED)).toEqual([]);
  });
});

describe("an analysis that reached nothing", () => {
  it("fails, so a mis-scoped config cannot report success over no files at all", async () => {
    expect(messagesIn(await over("exports-shapes"), REACHED)).toEqual(["no files were analysed"]);
  });

  it("says nothing once any file was read", async () => {
    expect(messagesIn(await over("barrel"), REACHED)).toEqual([]);
  });

  it("names a file the parser could not read, whose imports would otherwise vanish in silence", async () => {
    const torn = join(fixtureAt("barrel"), "torn.ts");
    const text = 'import { one } from "./index.js";\n<<<<<<< HEAD\nexport const a = one;\n=======\nexport const b = one;\n>>>>>>> theirs\n';
    const report = await check({
      root: fixtureAt("barrel"),
      zones: [{ name: "all", patterns: ["**"] }],
      overlay: new Map([[torn, text]]),
    });

    expect(findingsIn(report, REACHED).map(({ file, start, message }) => ({ file, start, message }))).toEqual([
      { file: torn, start: text.indexOf("<<<"), message: "could not be parsed (Encountered diff marker), so no claim can read it" },
    ]);
    const guidance = claimIn(report, REACHED)?.guidance ?? "";
    expect(guidance, "the remedy for a torn file, not for an empty run").not.toContain("`include`");
    expect(guidance, "the remedy for an edit that is half of a change").toContain("both halves as one edit");
  });

  it("tells the reader which two settings decide what was reached", async () => {
    const guidance = claimIn(await over("exports-shapes"), REACHED)?.guidance ?? "";

    expect(guidance).toContain("`include`");
    expect(guidance).toContain("`extensions`");
  });
});
