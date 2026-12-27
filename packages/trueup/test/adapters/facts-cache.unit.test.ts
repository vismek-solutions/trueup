import { createHash } from "node:crypto";
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { CACHE_DIRECTORY, cachedParse } from "../../src/adapters/parse/facts-cache.ts";
import { parseEach } from "../../src/adapters/parse/oxc-parse.ts";
import { analyze } from "../../src/main.ts";

const SOURCE = [
  "// the greeting a player sees",
  'export function greet(name: string) { return "hello " + name; }',
  "const twice = greet;",
  'const greeting = "hello";',
  "interface Greeting { readonly text: string }",
  "",
].join("\n");

const PARSING = fileURLToPath(new URL("../../src/adapters/parse", import.meta.url));

const rootWith = (): string => realpathSync(mkdtempSync(join(tmpdir(), "trueup-facts-")));

const freshly = (path: string, text: string) => parseEach(new Map([[path, text]])).get(path);

const copyParser = async () => {
  const root = rootWith();
  const directory = join(root, "src/adapters/parse");
  cpSync(join(PARSING, "../.."), join(root, "src"), { recursive: true });
  symlinkSync(join(PARSING, "../../../node_modules"), join(root, "node_modules"));
  const copy = (await import(pathToFileURL(join(directory, "facts-cache.ts")).href)) as { cachedParse: typeof cachedParse };
  return { root, directory, parse: copy.cachedParse };
};

// loaded inside a test, the parser's top level would count as covered by that test alone in a mutation run
const COPY = await copyParser();

describe("parsing through the store", () => {
  it("answers from the store exactly as a fresh parse would, and writes nothing when every file was stored", () => {
    const root = rootWith();
    const path = join(root, "a.ts");
    const sources = new Map([[path, SOURCE]]);
    const store = join(root, CACHE_DIRECTORY, "facts.json");

    cachedParse(root)(sources);
    const written = statSync(store).mtimeMs;
    const stored = cachedParse(root)(sources);

    expect(stored.get(path)).toEqual(freshly(path, SOURCE));
    expect(statSync(store).mtimeMs, "an answer served whole from the store rewrote it").toBe(written);
  });

  it("parses a file again once its text changes, rather than serving what was stored for it", () => {
    const root = rootWith();
    const path = join(root, "a.ts");
    const changed = SOURCE.replace("twice", "thrice");

    cachedParse(root)(new Map([[path, SOURCE]]));

    expect(cachedParse(root)(new Map([[path, changed]])).get(path)).toEqual(freshly(path, changed));
  });

  it("trusts no store written by another parser, even for the same text", () => {
    const root = rootWith();
    const path = join(root, "a.ts");
    const hash = createHash("sha1").update(SOURCE).digest("base64");
    const record = { path, imports: [], exports: [], esm: false };
    const forged = { hash, record, names: [], mentions: [], declarations: [], comments: [] };
    mkdirSync(join(root, CACHE_DIRECTORY));
    writeFileSync(
      join(root, CACHE_DIRECTORY, "facts.json"),
      JSON.stringify({ parser: "another", files: { [path]: forged } }),
    );

    expect(cachedParse(root)(new Map([[path, SOURCE]])).get(path)).toEqual(freshly(path, SOURCE));
  });

  it("trusts no store once any file of the parser changes, and trusts it while none does", () => {
    const { root, directory, parse } = COPY;
    const writtenBy = (): string => {
      parse(root)(new Map([[join(root, "a.ts"), SOURCE]]));
      return readFileSync(join(root, CACHE_DIRECTORY, "facts.json"), "utf8");
    };

    const first = writtenBy();
    expect(writtenBy()).toBe(first);

    appendFileSync(join(directory, "comments.ts"), "// changed\n");
    expect(writtenBy()).not.toBe(first);
  });

  it("is read by code of its own directory alone, the only code whose change empties the store", () => {
    const reached = analyze({ roots: [join(PARSING, "../..")] })
      .edges.filter(({ from, kind, specifier }) => dirname(from) === PARSING && kind === "value" && specifier.startsWith("."))
      .map(({ via }) => via)
      .filter((via) => dirname(via) !== PARSING);

    expect([...new Set(reached)].map((path) => relative(PARSING, path))).toEqual(["../../ports/module-record.ts"]);
  });
});
