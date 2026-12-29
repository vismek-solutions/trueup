import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { reachOf } from "../../src/adapters/serena/sweep.ts";

const ROOT = "/project";
const TEXT = 'zones: [\n  { name: "engine" },\n]\n';

const reached =
  (path: string, text = TEXT) =>
  (input: Record<string, unknown>): boolean | undefined =>
    reachOf({ mode: "literal", needle: "engine", ...input })?.({ root: ROOT, path: join(ROOT, path), text });

const MEMBER = "packages/ui/trueup.config.ts";
const inMember = reached(MEMBER);

describe("telling whether a replacement across files would change one of them", () => {
  it("looks for the text to replace, across lines where a pattern says so", () => {
    expect(inMember({})).toBe(true);
    expect(inMember({ needle: "Engine" })).toBe(false);
    expect(inMember({ needle: "e.g" })).toBe(false);
    expect(inMember({ mode: "regex", needle: "zones.*engine" })).toBe(true);
    expect(inMember({ mode: "regex", needle: "^\\]$" })).toBe(true);
    expect(inMember({ mode: "regex", needle: "zones.*runner" })).toBe(false);
  });

  it("reads a file with Windows line endings as Serena does, with plain ones", () => {
    const onWindows = reached(MEMBER, TEXT.replaceAll("\n", "\r\n"));

    expect(onWindows({ needle: "zones: [\n  {" })).toBe(true);
  });

  it("counts a pattern that Python reads in its own way as one that finds something", () => {
    const pythonOnly = ["(?P<name>runner)", "runner\\Z", "(?i)runner", "x{,3}runner", "x{,}runner"];
    const closingFirst = ["[]}]runner", "[^]x]runner", "\\\\[]x]runner"];
    const alike = ["[\\]}]runner", "runner\\[]", "runner\\[\\]"];

    for (const needle of [...pythonOnly, ...closingFirst]) {
      expect(inMember({ mode: "regex", needle }), needle).toBe(true);
    }
    for (const needle of alike) expect(inMember({ mode: "regex", needle }), needle).toBe(false);
  });

  it("counts a letter with an accent as part of a word, as Python does", () => {
    const inAccents = reached(MEMBER, "// kôň\n");

    expect(inAccents({ mode: "regex", needle: "k\\w+$" })).toBe(true);
    expect(inAccents({ mode: "regex", needle: "kôň" })).toBe(true);
    expect(inAccents({ mode: "regex", needle: "k\\w{3}" })).toBe(false);
    expect(inMember({ mode: "regex", needle: "ň" })).toBe(false);
  });

  it("stays inside the folder or the file the replacement names", () => {
    for (const relative_path of ["", ".", "packages", "packages/ui/", MEMBER, join(ROOT, "packages")]) {
      expect(inMember({ relative_path }), relative_path).toBe(true);
    }
    for (const relative_path of ["src", "packages/u", "packages/ui/src"]) {
      expect(inMember({ relative_path }), relative_path).toBe(false);
    }
  });

  it("reads a path pattern by the rules of Serena, where two stars reach past a slash anywhere", () => {
    const matching = ["**/*.ts", "**.ts", "packages/**", "packages/*/*.{js,ts}", "**/trueup.config.[jt]s", MEMBER];
    const others = ["*.ts", "packages/*.ts", "!src/**", "**/trueup.config.[!t]s", "src/**", "**/*.t"];

    for (const pattern of matching) {
      expect(inMember({ paths_include_glob: pattern }), `only ${pattern}`).toBe(true);
      expect(inMember({ paths_exclude_glob: pattern }), `without ${pattern}`).toBe(false);
    }
    for (const pattern of others) {
      expect(inMember({ paths_include_glob: pattern }), `only ${pattern}`).toBe(false);
      expect(inMember({ paths_exclude_glob: pattern }), `without ${pattern}`).toBe(true);
    }
    expect(inMember({ paths_include_glob: "**/*.ts", paths_exclude_glob: "packages/**" })).toBe(false);
  });

  it("follows the choice of single places, which names the file of each", () => {
    expect(inMember({ occurrence_ids: ["src/a.ts:0@0123456789abcdef", `${MEMBER}:0@0123456789abcdef`] })).toBe(true);
    expect(inMember({ occurrence_ids: ["src/a.ts:0@0123456789abcdef"] })).toBe(false);
  });

  it("has nothing to say about a dry run, or a call without a text to replace", () => {
    expect(reachOf({ mode: "literal", needle: "engine", dry_run: true })).toBeNull();
    expect(reachOf({ mode: "literal" })).toBeNull();
  });
});
