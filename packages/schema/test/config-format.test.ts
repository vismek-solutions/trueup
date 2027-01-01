import { readFileSync } from "node:fs";
import { Ajv, type ValidateFunction } from "ajv";
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { CONFIG_FORMAT, type WrittenMember, type WrittenRoot } from "../src/index.ts";

const FILE = "trueup.yaml";

const ZONE = { name: "core", patterns: ["src/core/**"] };

const EVERYWHERE = {
  zones: [
    { ...ZONE, description: "What the shop sells.", role: "wiring", shared: true },
    { ...ZONE, name: "spec", role: "tests" },
    { ...ZONE, name: "door", role: "api", shared: false },
  ],
  boundaries: [
    { from: "core", allow: [] },
    { from: "core", allow: ["ports"], anchor: "declaring-file", ignoreTypeOnly: true },
    { from: "core", allow: ["ports"], anchor: "imported-module" },
  ],
  seams: [{ generic: "engine", domain: ["shop"], allow: ["price"], minLiteralLength: 4 }],
  isolate: [{ siblings: "src/features", except: ["shared", { shared: "ui", allow: ["shared"] }], wiring: ["index.ts"] }],
  rules: [{ use: "./rules/no-raw-sql.ts" }, { use: "../rules/shared.ts" }, { use: "@acme/rules/no-raw-sql" }],
  maxFilesPerDirectory: 12,
} as const satisfies Partial<WrittenRoot>;

const EVERY_ROOT_KEY = {
  ...EVERYWHERE,
  assets: ["**/*.css"],
  colocation: true,
  command: "pnpm lint:arch",
  deferAtWrite: ["no-declaration-is-written-twice"],
  duplication: 60,
  extensions: [".ts"],
  externals: ["astro:*"],
  ignoreDirectories: ["dist"],
  include: ["packages/app"],
  memberNames: { "packages/admin/app": "admin" },
  members: ["packages/*"],
  protect: { paths: ["CLAUDE.md"], except: ["docs/**"], decision: "ask" },
  readerships: true,
  reviewable: { additions: 400, deletions: 0, severity: "warning", nearing: 0.8, base: "main", except: ["*.md"] },
  rulePackages: { "@acme/rules": "^2.1.0" },
  runners: [
    { use: "biome", command: ["npx", "biome"], paths: ["src"], maxDiagnostics: 50, write: true },
    { use: "oxlint", command: ["oxlint"], paths: ["src"], categories: ["correctness"], write: false },
    { use: "eslint", command: ["eslint"], patterns: ["src/**"], reportSuppressed: true, write: true },
    {
      use: "fallow",
      command: ["fallow"],
      categories: ["unused-files"],
      duplication: { mode: "mild", minLines: 5, minTokens: 50 },
      severity: "warning",
    },
  ],
  testInternals: true,
  text: {
    files: ["**/*.md"],
    comments: true,
    strings: ["src/**"],
    marks: [";"],
    words: [{ word: "utilize", instead: "use" }],
    maxSentenceWords: 30,
    maxParagraphSentences: 5,
    maxInlineCodeWords: 4,
    links: true,
    maxSectionWordsWithoutExample: 200,
  },
} as const satisfies Required<WrittenRoot>;

const EVERY_MEMBER_KEY = {
  ...EVERYWHERE,
  allow: ["schema", { package: "shared", for: ["core"] }],
  doorsFromExports: false,
} as const satisfies Required<WrittenMember>;

const ROOT = { zones: [ZONE] };

type Written = Readonly<Record<string, unknown>>;

const ACCEPTED: Written = {
  "only zones": ROOT,
  "only members": { members: ["packages/*"] },
  "format 1": { format: 1, ...ROOT },
  "a plain list under protect": { ...ROOT, protect: ["CLAUDE.md"] },
  "a runner without settings": { ...ROOT, runners: [{ use: "biome" }] },
  "a path with a hyphen further in": { ...ROOT, runners: [{ use: "biome", paths: ["./-old", "my-app"] }] },
};

const REFUSED: Written = {
  "an empty file": null,
  "a list": [ROOT],
  "neither zones nor members": { colocation: true },
  "a newer format": { ...ROOT, format: 2 },
  "format 0": { ...ROOT, format: 0 },
  "half a format": { ...ROOT, format: 1.5 },
  "an unknown key": { ...ROOT, zone: [] },
  "a key of a package": { ...ROOT, allow: ["schema"] },
  "a key without a value": { ...ROOT, boundaries: null },
  "zones that are no list": { zones: ZONE },
  "a zone without patterns": { zones: [{ name: "core" }] },
  "a zone with an unknown key": { zones: [{ ...ZONE, pattern: "src/**" }] },
  "a zone with an empty description": { zones: [{ ...ZONE, description: " " }] },
  "a zone with an unknown role": { zones: [{ ...ZONE, role: "main" }] },
  "one pattern that is no list": { zones: [{ ...ZONE, patterns: "src/**" }] },
  "a blank pattern": { zones: [{ ...ZONE, patterns: [""] }] },
  "a number below zero": { ...ROOT, duplication: -1 },
  "a number in quotes": { ...ROOT, duplication: "60" },
  "a switch in quotes": { ...ROOT, colocation: "true" },
  "a list written as a mapping": { ...ROOT, ignoreDirectories: { add: ["out"] } },
  "a shared sibling without its list": { ...ROOT, isolate: [{ siblings: "src/a", except: [{ shared: "ui" }] }] },
  "a number under protect": { ...ROOT, protect: 3 },
  "an unknown runner": { ...ROOT, runners: [{ use: "tslint" }] },
  "a runner in a list": { ...ROOT, runners: [{ use: ["biome"] }] },
  "a runner as a plain name": { ...ROOT, runners: ["biome"] },
  "a setting of another runner": { ...ROOT, runners: [{ use: "fallow", paths: ["src"] }] },
  "an option among the paths of biome": { ...ROOT, runners: [{ use: "biome", paths: ["src", "--config-path=x"] }] },
  "an option among the paths of oxlint": { ...ROOT, runners: [{ use: "oxlint", paths: ["--init"] }] },
  "an option among the patterns of eslint": { ...ROOT, runners: [{ use: "eslint", patterns: ["-o"] }] },
  "a blank path of a linter": { ...ROOT, runners: [{ use: "biome", paths: [" "] }] },
  "a rule as a plain path": { ...ROOT, rules: ["./rules/no-raw-sql.ts"] },
  "a rule with settings": { ...ROOT, rules: [{ use: "./rules/no-raw-sql.ts", version: "1" }] },
  "a rule from the top of the disk": { ...ROOT, rules: [{ use: "/rules/no-raw-sql.ts" }] },
  "a rule with a named export": { ...ROOT, rules: [{ use: "./rules.ts#noRawSql" }] },
  "a rule that leaves its package": { ...ROOT, rules: [{ use: "@acme/../../../no-raw-sql.js" }] },
  "a rule that ends above its package": { ...ROOT, rules: [{ use: "@acme/rules/.." }] },
  "a rule with an address": { ...ROOT, rules: [{ use: "file:///rules/no-raw-sql.js" }] },
  "a rule with a backslash": { ...ROOT, rules: [{ use: ".\\rules\\no-raw-sql.ts" }] },
  "a version that is a number": { ...ROOT, rulePackages: { "@acme/rules": 2.1 } },
};

const MEMBER_REFUSED: Written = {
  "an empty file": null,
  "no zones": { allow: ["schema"] },
  "a key of the main file": { ...ROOT, runners: [] },
  "an unknown key": { ...ROOT, allows: [] },
  "a package opened to some zones without naming them": { ...ROOT, allow: [{ package: "shared" }] },
  "a newer format": { ...ROOT, format: 2 },
  "a zone with the api role beside the derived one": { doorsFromExports: true, zones: [{ ...ZONE, role: "api" }] },
  "a zone called api beside the derived one": { doorsFromExports: true, zones: [{ ...ZONE, name: "api" }] },
};

const schemaIn = (name: string): object =>
  JSON.parse(readFileSync(new URL(`../schemas/${name}.schema.json`, import.meta.url), "utf8"));

const fitsOf = (name: string): ValidateFunction =>
  new Ajv({ strictTypes: false, schemas: name === "config" ? [] : [schemaIn("config")] }).compile(schemaIn(name));

const refusedBy = (takes: (written: unknown) => boolean, tried: Written): readonly string[] =>
  Object.entries(tried)
    .filter(([, written]) => !takes(written))
    .map(([name]) => name);

type SchemaNode = Readonly<Record<string, unknown>>;

const isNode = (value: unknown): value is SchemaNode => typeof value === "object" && value !== null;

const isExplained = (key: unknown, definitions: unknown): boolean => {
  if (!isNode(key)) return false;
  if (typeof key.description === "string") return true;
  const name = String(key.$ref).split("#/definitions/")[1];
  return name !== undefined && isNode(definitions) && isExplained(definitions[name], definitions);
};

const unexplainedKeysIn = (node: unknown, definitions: unknown, path: string): readonly string[] => {
  if (!isNode(node)) return [];
  const keys = isNode(node.properties) ? Object.entries(node.properties) : [];
  return [
    ...keys.filter(([, key]) => !isExplained(key, definitions)).map(([name]) => `${path}/${name}`),
    ...Object.entries(node).flatMap(([name, inner]) => unexplainedKeysIn(inner, definitions, `${path}/${name}`)),
  ];
};

const problemsIn = (text: string): readonly string[] => {
  const parsed = CONFIG_FORMAT.parseRoot(FILE, text);
  if (parsed.kind !== "invalid") return [parsed.kind];
  return parsed.problems.map(({ line, says, fix }) => `line ${line}, ${says}: ${fix}`);
};

describe("the format of trueup.yaml", () => {
  it("is the same for the schema and for the reader", () => {
    const fits = fitsOf("config");
    const tried = { "every key": EVERY_ROOT_KEY, ...ACCEPTED, ...REFUSED };

    expect(refusedBy((written) => fits(written), tried)).toEqual(Object.keys(REFUSED));
    expect(refusedBy((written) => CONFIG_FORMAT.parseRoot(FILE, stringify(written)).kind === "valid", tried)).toEqual(
      Object.keys(REFUSED),
    );
  });

  it("is the same for the schema and for the reader in a package", () => {
    const fits = fitsOf("member");
    const accepted = { "every key": EVERY_MEMBER_KEY, "only zones": ROOT, "a door": { ...ROOT, doorsFromExports: true } };
    const tried = { ...accepted, ...MEMBER_REFUSED };

    expect(refusedBy((written) => fits(written), tried)).toEqual(Object.keys(MEMBER_REFUSED));
    expect(refusedBy((written) => CONFIG_FORMAT.parseMember(FILE, stringify(written)).kind === "valid", tried)).toEqual(
      Object.keys(MEMBER_REFUSED),
    );
  });

  it("explains every key to an editor", () => {
    const config = schemaIn("config");
    const definitions = isNode(config) ? config.definitions : undefined;

    expect(isNode(definitions)).toBe(true);
    expect(unexplainedKeysIn(config, definitions, "config")).toEqual([]);
    expect(unexplainedKeysIn(schemaIn("member"), definitions, "member")).toEqual([]);
    expect(unexplainedKeysIn({ properties: { bare: { $ref: "#/definitions/text" } } }, definitions, "")).toEqual([
      "/bare",
    ]);
  });

  it("hands over the settings as they are written, without the format", () => {
    expect(CONFIG_FORMAT.parseRoot(FILE, stringify({ format: 1, ...EVERY_ROOT_KEY }))).toEqual({
      kind: "valid",
      config: EVERY_ROOT_KEY,
    });
  });

  it("writes settings that read back the same, the format first and a repeated list in full", () => {
    const text = CONFIG_FORMAT.textOf({ ...EVERY_ROOT_KEY, assets: EVERY_ROOT_KEY.externals });

    expect(text).toMatch(/^format: 1\n/);
    expect(text).toContain("assets:\n  - astro:*\n");
    expect(text).toContain("externals:\n  - astro:*\n");
    expect(CONFIG_FORMAT.parseRoot(FILE, text)).toEqual({
      kind: "valid",
      config: { ...EVERY_ROOT_KEY, assets: ["astro:*"] },
    });
  });

  it("names only the format of a file that a newer version wrote", () => {
    expect(CONFIG_FORMAT.parseRoot(FILE, "format: 2\nlayers: []\n")).toEqual({ kind: "newer", format: 2, reads: 1 });
  });

  it("says where each problem is and what to write instead", () => {
    const text = `
zones:
  - name: core
    patterns: src/**
allow: [schema]
colour: red
constructor: red
rulePackages:
  "@acme/rules": 2
rules:
  - use: "#one"
`;
    expect(problemsIn(text)).toEqual([
      'line 4, "zones[0].patterns" is not a list: write each entry on its own line, with a hyphen in front of it',
      'line 5, "allow" is not a key of the main configuration: move it to the trueup.yaml of the package it is about',
      expect.stringMatching(/^line 6, "colour" is not a key of the main configuration: use only zones, boundaries, /),
      expect.stringMatching(/^line 7, "constructor" is not a key of the main configuration: use only zones, /),
      expect.stringMatching(/^line 9, "rulePackages.@acme\/rules" is not a version in quotes: /),
      expect.stringMatching(/^line 11, "rules\[0\].use" is not the path of a rule: /),
    ]);
  });

  it("names the line of each key that is written twice", () => {
    const twice = (line: number, column: number): string =>
      `line ${line}, it is not valid YAML: Map keys must be unique at line ${line}, column ${column}: correct the line it names`;

    expect(problemsIn("zones:\n  - name: core\n    patterns: [a]\n    name: shop\nzones: []\n")).toEqual([
      twice(5, 1),
      twice(4, 5),
    ]);
    expect(problemsIn("zones: [{ name: core, patterns: [a], name: shop }]\n")).toEqual([twice(1, 38)]);
  });

  it("names the line where a bracket or a quote opens that nothing closes", () => {
    const open = (sign: string, line: number, column: number): string =>
      `line ${line}, it is not valid YAML: nothing closes the ${sign} at line ${line}, column ${column}: close it with a `;
    const indented = ", and indent every line in between";

    expect(problemsIn("boundaries:\n  - from: web\n    allow: [\nassets: [dist]\n")).toEqual([
      `${open("[", 3, 12)}]${indented}`,
    ]);
    expect(problemsIn("assets: [[a]")).toEqual([`${open("[", 1, 9)}]${indented}`]);
    expect(problemsIn("zones:\n  - { name: core, patterns: [a]\ncolocation: true\n")).toEqual([
      `${open("{", 2, 5)}}${indented}`,
    ]);
    expect(problemsIn('zones:\n  - name: "core\n    patterns: [a]\ncolocation: true\n')).toEqual([
      `${open('"', 2, 11)}"`,
    ]);
    expect(problemsIn("zones: []\ncommand: '\n")).toEqual([`${open("'", 2, 10)}'`]);
    expect(problemsIn("zones: [\n  a,\nassets: [b\n")).toEqual([
      `${open("[", 1, 8)}]${indented}`,
      `${open("[", 3, 9)}]${indented}`,
    ]);
  });

  it("refuses each zone that repeats a name, in the main file and in a package", () => {
    const text = stringify({ zones: [ZONE, { ...ZONE, name: "shop" }, ZONE, { patterns: ["a"] }, ZONE] });
    const problems = [
      { file: FILE, line: 9, says: '"zones[3].name" is missing', fix: "add the key with a text" },
      { file: FILE, line: 8, says: '"zones[2].name" repeats "core"', fix: "give each entry a name of its own" },
      { file: FILE, line: 11, says: '"zones[4].name" repeats "core"', fix: "give each entry a name of its own" },
    ];

    expect(CONFIG_FORMAT.parseRoot(FILE, text)).toEqual({ kind: "invalid", problems });
    expect(CONFIG_FORMAT.parseMember(FILE, text)).toEqual({ kind: "invalid", problems });
  });

  it("names the line of each zone that stands beside the door trueup derives", () => {
    const zones = [{ ...ZONE, name: "api" }, ZONE, { ...ZONE, name: "door", role: "api" }];

    expect(CONFIG_FORMAT.parseMember(FILE, stringify({ doorsFromExports: true, zones }))).toEqual({
      kind: "invalid",
      problems: [
        {
          file: FILE,
          line: 3,
          says: '"zones[0].name" is api beside "doorsFromExports"',
          fix: "give this zone another name, because doorsFromExports makes one with this name",
        },
        {
          file: FILE,
          line: 10,
          says: '"zones[2]" has the role api beside "doorsFromExports"',
          fix: "remove this zone, because doorsFromExports makes the api zone",
        },
      ],
    });
  });

  it("reads a file with thousands of keys before the test runs out of time", { timeout: 15_000 }, () => {
    const names = Array.from({ length: 30_000 }, (_, at) => `  package-${at}: "1.0.0"\n`).join("");

    expect(problemsIn(`zones: []\nrulePackages:\n${names}`)).toEqual(["valid"]);
  });

  it("refuses a pattern that YAML reads as something else", () => {
    const pattern = (written: string): readonly string[] =>
      problemsIn(`zones:\n  - name: core\n    patterns:\n      - ${written}\n`);

    expect(pattern("!(old)/**")).toEqual([expect.stringMatching(/^line 4, it is not valid YAML/)]);
    expect(pattern("**/*.ts")).toEqual([expect.stringMatching(/^line 4, it is not valid YAML/)]);
    expect(pattern('"!(old)/**"')).toEqual(["valid"]);
  });
});
