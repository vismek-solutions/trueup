import { existsSync, lstatSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { EXIT_BAD_RULEBOOK, EXIT_BAD_USAGE,EXIT_CLEAN, EXIT_ERRORS } from "../../../src/cli/command.ts";
import { runMigrate } from "../../../src/cli/migrate/run.ts";
import { copyOfFixture, discard, discardTemporaryProjects, temporaryProject } from "../../support/fixtures.ts";
import { messagesIn, reportForConfig } from "../../support/report.ts";

const TRUEUP = fileURLToPath(new URL("../../../src/index.ts", import.meta.url));
const ZONES = 'zones: [{ name: "app", patterns: ["src/**"] }]';
const PACKAGES = ["", "packages/lib/", "packages/ui/", "apps/docs/"];

afterEach(discardTemporaryProjects);

const migrated = async (cwd: string, argv: readonly string[] = []): Promise<{ code: number; said: string }> => {
  const lines: string[] = [];
  const code = await runMigrate({ cwd, argv, write: (line) => lines.push(line) });
  return { code, said: lines.join("\n") };
};

const projectWith = (config: string, files: Readonly<Record<string, string>> = {}): string =>
  temporaryProject({ "src/a.ts": "export const a = 1;\n", "trueup.config.ts": config, ...files });

const ruleNamed = (name: string, exported = "rule"): string =>
  `export const ${exported} = { name: "${name}", guidance: "Do not.", check: () => [{ message: "${name} found it" }] };\n`;

const baselineOn = (...files: readonly (string | null)[]): string =>
  JSON.stringify({ entries: files.map((file) => ({ claim: "every-grant-has-a-dependency", file, message: "m" })) });

const reportAfterTheSwitch =async (project: string, folders: readonly string[] = [""]) => {
  for (const folder of folders) rmSync(join(project, folder, "trueup.config.ts"));
  return await reportForConfig(join(project, "trueup.yaml"));
};

describe("trueup migrate", () => {
  it("writes files that give the same report once the old ones are deleted, packages included", async () => {
    const copy = copyOfFixture("federated");
    const old = (): readonly string[] =>
      PACKAGES.map((folder) => readFileSync(join(copy, folder, "trueup.config.ts"), "utf8"));

    try {
      const before = old();
      const expected = await reportForConfig(join(copy, "trueup.config.ts"));
      const { code, said } = await migrated(copy);

      expect(code, said).toBe(EXIT_CLEAN);
      for (const folder of PACKAGES) expect(said).toContain(`wrote ${folder}trueup.yaml`);
      expect(said).toContain("The old files are unchanged and still in force. Deleting them is the switch:");
      expect(old()).toEqual(before);

      const actual = await reportAfterTheSwitch(copy, PACKAGES);
      expect(expected.claims.flatMap(({ findings }) => findings)).not.toEqual([]);
      expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
    } finally {
      discard(copy);
    }
  });

  it("names a rule by its own file, also when it is imported through another, or by its package", async () => {
    const project = projectWith(
      [
        'import { direct } from "./rules/direct.ts";',
        'import { first, second } from "./rules/index.ts";',
        'import { rule as installed } from "@acme/rules/installed";',
        `export default { ${ZONES}, rules: [direct, second, installed, first] };`,
      ].join("\n"),
      {
        "rules/direct.ts": ruleNamed("direct", "direct"),
        "rules/first.ts": ruleNamed("first", "first"),
        "rules/second.ts": ruleNamed("second", "second"),
        "rules/index.ts": 'export { first } from "./first.ts";\nexport { second } from "./second.ts";\n',
        "node_modules/@acme/rules/package.json": JSON.stringify({
          name: "@acme/rules",
          version: "1.0.0",
          type: "module",
          exports: { "./installed": "./installed.js" },
        }),
        "node_modules/@acme/rules/installed.js": ruleNamed("installed"),
      },
    );
    const { code, said } = await migrated(project);

    expect(code, said).toBe(EXIT_CLEAN);
    expect(readFileSync(join(project, "trueup.yaml"), "utf8")).toContain(
      [
        "rules:",
        "  - use: ./rules/direct.ts",
        "  - use: ./rules/second.ts",
        '  - use: "@acme/rules/installed"',
        "  - use: ./rules/first.ts",
      ].join("\n"),
    );
    expect(said).toContain(
      "These rule files lie in no zone, which the check reports after the switch. Give each one a zone:\n" +
        "  rules/direct.ts\n  rules/second.ts\n  rules/first.ts",
    );
    expect(said).not.toContain("calculate a value");

    const report = await reportAfterTheSwitch(project);
    for (const name of ["direct", "first", "second", "installed"]) {
      expect(messagesIn(report, name)).toEqual([`${name} found it`]);
    }
  });

  it("writes nothing for what yaml cannot hold, and names each obstacle with what to do", async () => {
    const project = projectWith(
      [
        `import { biomeRunner } from "${TRUEUP}";`,
        'import { one } from "./rules/two.ts";',
        'const inline = { name: "inline", guidance: "Do not.", check: () => [] };',
        "export default {",
        `  ${ZONES},`,
        '  boundaries: [{ from: "app", allow: [], governs: () => true }],',
        "  rules: [inline, one],",
        "  runners: [biomeRunner(), { ...biomeRunner(), run: () => [] }],",
        "  changes: { read: () => undefined },",
        "  maxFilesPerDirectory: Number.POSITIVE_INFINITY,",
        "  externals: [/^astro:/],",
        "};",
      ].join("\n"),
      { "rules/two.ts": `${ruleNamed("one", "one")}${ruleNamed("two", "two")}` },
    );
    const { code, said } = await migrated(project);
    const place = " The new file needs a zone, and your tsconfig.json has to include it.";

    expect(code).toBe(EXIT_ERRORS);
    expect(existsSync(join(project, "trueup.yaml"))).toBe(false);
    expect(said.split("\n").filter((line) => line.endsWith(place))).toHaveLength(2);
    expect(said.split("\n")).toEqual([
      "nothing was written, because trueup.yaml cannot say the same as this file yet",
      "",
      "trueup.config.ts",
      expect.stringMatching(/^ {2}boundaries\[0\]\.governs has no place in trueup\.yaml\. Add the zones /),
      expect.stringMatching(/^ {2}rules\[0\] is the rule inline, which no imported file exports\. Move it /),
      expect.stringMatching(/^ {2}rules\[1\] is the rule one from \.\/rules\/two\.ts, which exports 2 rules\. Give /),
      expect.stringMatching(/^ {2}runners\[1\] is the runner biome, which was made or changed by hand\. Use /),
      expect.stringMatching(/^ {2}changes has no place in trueup\.yaml, which reads the changes from git\. Remove it/),
      expect.stringMatching(/^ {2}maxFilesPerDirectory holds Infinity, which trueup\.yaml cannot carry\. Write /),
      expect.stringMatching(/^ {2}externals\[0\] holds an object of the class RegExp, which trueup\.yaml cannot /),
    ]);
  });

  it("writes no file at all when one package has an obstacle", async () => {
    const project = projectWith('export default { members: ["packages/*"] };', {
      "packages/lib/trueup.config.ts": `export default { ${ZONES}, rules: [{ name: "x", guidance: "", check: () => [] }] };`,
      "packages/ui/trueup.config.ts": `export default { ${ZONES} };`,
    });
    const { code, said } = await migrated(project);

    expect(code).toBe(EXIT_ERRORS);
    expect(said).toContain("packages/lib/trueup.config.ts\n  rules[0] is the rule x");
    for (const folder of ["", "packages/lib", "packages/ui"]) {
      expect(existsSync(join(project, folder, "trueup.yaml"))).toBe(false);
    }
  });

  it("refuses when a trueup.yaml is already there, as on a second run, and leaves it alone", async () => {
    const project = projectWith(`export default { ${ZONES} };`);
    await migrated(project);
    const written = readFileSync(join(project, "trueup.yaml"), "utf8");
    const refusal = { code: EXIT_BAD_USAGE, said: "trueup.yaml already exists, so nothing was written" };

    expect(await migrated(project)).toEqual(refusal);
    rmSync(join(project, "trueup.config.ts"));
    expect(await migrated(project)).toEqual(refusal);
    expect(readFileSync(join(project, "trueup.yaml"), "utf8")).toBe(written);
  });

  it("moves the packages that still have an old file, and leaves the ones in yaml alone", async () => {
    const inYaml = 'format: 1\nzones:\n  - name: app\n    patterns: [src/**] # kept\n';
    const project = temporaryProject({
      "trueup.yaml": "format: 1\nmembers: [packages/*]\nzones: []\n",
      "packages/lib/trueup.config.ts": `export default { ${ZONES} };`,
      "packages/lib/src/a.ts": "export const a = 1;\n",
      "packages/ui/trueup.yaml": inYaml,
      "packages/ui/src/b.ts": 'import { a } from "../../lib/src/a.ts";\nexport const b = a;\n',
    });
    const expected = await reportForConfig(join(project, "trueup.yaml"));
    const { code, said } = await migrated(project);

    expect(code, said).toBe(EXIT_CLEAN);
    expect(said.split("\n")).toEqual([
      "wrote packages/lib/trueup.yaml",
      "",
      "The old files are unchanged and still in force. Deleting them is the switch:",
      "  packages/lib/trueup.config.ts",
    ]);
    expect(readFileSync(join(project, "packages/ui/trueup.yaml"), "utf8")).toBe(inYaml);
    expect(await migrated(project), "a switch that is not finished").toEqual({
      code: EXIT_BAD_USAGE,
      said: "packages/lib/trueup.yaml already exists, so nothing was written",
    });

    const actual = await reportAfterTheSwitch(project, ["packages/lib"]);
    expect(expected.claims.flatMap(({ findings }) => findings)).not.toEqual([]);
    expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
  });

  it("leaves no new file behind when one of them cannot be written", async () => {
    const project = projectWith('export default { members: ["packages/*"] };', {
      "packages/lib/trueup.config.ts": `export default { ${ZONES} };`,
    });
    const taken = join(project, "packages/lib/trueup.yaml");
    symlinkSync(join(project, "gone.yaml"), taken);
    const { code, said } = await migrated(project);

    expect(code).toBe(EXIT_ERRORS);
    expect(said).toContain("a file could not be written, so no new file was left behind: ");
    expect(existsSync(join(project, "trueup.yaml"))).toBe(false);
    expect(lstatSync(taken).isSymbolicLink(), "what stood in the way is not ours to remove").toBe(true);
  });

  it("writes nothing when it is given an argument, or when the baseline cannot be read", async () => {
    const project = projectWith(`export default { ${ZONES} };`);
    const broken = projectWith(`export default { ${ZONES} };`, { "trueup.baseline.json": "<<<<<<<\n" });

    expect((await migrated(project, ["--force"])).code).toBe(EXIT_BAD_USAGE);
    expect((await migrated(broken)).code).toBe(EXIT_BAD_RULEBOOK);
    for (const folder of [project, broken]) expect(existsSync(join(folder, "trueup.yaml"))).toBe(false);
  });
});

describe("what trueup migrate leaves to a person", () => {
  const configWriting = (write: string): string =>
    `import { biomeRunner } from "${TRUEUP}";\nexport default { ${ZONES}, runners: [biomeRunner({ write: ${write} })] };\n`;

  it("lists the comments that stay behind and every line that names an old file, without its text", async () => {
    const project = projectWith(`// why it is so\nexport default {\n  /* the only zone */\n  ${ZONES},\n};\n`, {
      ".github/CODEOWNERS": "* @acme/all\n/trueup.config.ts @acme/owners\n",
      ".claude/settings.json": '{\n  "denyWrite": ["trueup.config.ts"]\n}\n',
      ".fallowrc.json": '{ "entry": ["trueup.config.ts"] }\n',
    });
    const { said } = await migrated(project);

    expect(said).toContain("Comments did not move. Copy the ones you need:\n  trueup.config.ts, lines 1, 3\n");
    expect(said).toContain(
      [
        "These lines name an old file. Write trueup.yaml there instead:",
        "  .github/CODEOWNERS, line 2",
        "  .claude/settings.json, line 2",
        "These lines name an old file for fallow. Remove its name there, since nothing has to take its place:",
        "  .fallowrc.json, line 1",
      ].join("\n"),
    );
    expect(said).not.toContain("@acme/owners");
  });

  it("asks for the rule files in fallow's config, and for a new baseline when it holds an old file", async () => {
    const project = projectWith(
      `import { rule } from "./rules/one.ts";\nexport default { members: ["packages/*"], ${ZONES}, rules: [rule] };\n`,
      {
        "rules/one.ts": ruleNamed("one"),
        "packages/lib/trueup.config.ts": `export default { ${ZONES} };`,
        "fallow.toml": 'supportEntry = ["trueup.config.ts"]\n',
        "trueup.baseline.json": baselineOn("packages/lib/trueup.config.ts", "packages/lib/trueup.config.ts", "src/a.ts"),
      },
    );
    const { said } = await migrated(project);

    expect(said).toContain(
      [
        "These lines name an old file for fallow. Name the rule files there instead, since trueup.yaml imports nothing:",
        "  fallow.toml, line 1",
        "The baseline holds findings about these files, which fail as new after the switch." +
          " Once nothing else is new, run the check with `--update-baseline`:",
        "  packages/lib/trueup.config.ts",
      ].join("\n"),
    );
    expect(said.endsWith("  packages/lib/trueup.config.ts"), "each file once, and none that stays").toBe(true);
  });

  it("says that a plain write no longer repairs in CI, and is silent when the old file kept to that", async () => {
    const saidFor = async (write: string): Promise<string> => (await migrated(projectWith(configWriting(write)))).said;
    const note = "trueup.yaml repairs files only while CI is not set. The old file repaired them there too:\n  trueup.config.ts";

    expect(await saidFor("true")).toContain(note);
    expect(await saidFor("!process.env.NO_SUCH_VARIABLE")).toContain(note);
    expect(await saidFor("process.env.CI === undefined || true")).not.toContain("repairs files only");
    expect(await saidFor("false")).not.toContain("repairs files only");
  });

  it("has nothing to list for a plain configuration", async () => {
    const { said } = await migrated(
      projectWith(`export default { ${ZONES} };`, { "trueup.baseline.json": baselineOn("src/a.ts", null) }),
    );

    expect(said.trimEnd()).toMatch(/Deleting them is the switch:\n {2}trueup\.config\.ts$/);
  });

  it("names each line that calculates a value, and none that is written out in a constant or a call", async () => {
    const linesIn = async (...lines: readonly string[]): Promise<string | undefined> => {
      const { code, said } = await migrated(projectWith(lines.join("\n"), { "limits.ts": "export const limits = { max: 60 };\n" }));
      expect(code, said).toBe(EXIT_CLEAN);
      return /calculate a value.*\n {2}trueup\.config\.ts, (.*)/.exec(said)?.[1];
    };

    expect(
      await linesIn(
        `import { biomeRunner } from "${TRUEUP}";`,
        "const max = 60;",
        "const config = {",
        `  ${ZONES},`,
        "  duplication: max as number,",
        "  colocation: !false,",
        "  readerships: undefined,",
        '  runners: [biomeRunner({ paths: ["src"] })],',
        "};",
        "export default config;",
      ),
    ).toBeUndefined();

    expect(
      await linesIn(
        'import { limits } from "./limits.ts";',
        "const strict = process.env.STRICT === undefined;",
        "let loose = false;",
        "export default {",
        `  ${ZONES},`,
        "  duplication: limits.max,",
        "  colocation: strict,",
        "  readerships: loose,",
        "  testInternals: strict,",
        '  externals: ["b", "a"].sort(),',
        "};",
      ),
    ).toBe("lines 2, 6, 8, 10");
  });

  it("is silent about a rule file that has a zone or that the check does not read", async () => {
    const { code, said } = await migrated(
      projectWith(
        [
          'import { rule as zoned } from "./src/rules/one.ts";',
          'import { rule as unread } from "./dist/two.js";',
          `export default { ${ZONES}, rules: [zoned, unread] };`,
        ].join("\n"),
        { "src/rules/one.ts": ruleNamed("one"), "dist/two.js": ruleNamed("two") },
      ),
    );

    expect(code, said).toBe(EXIT_CLEAN);
    expect(said).not.toContain("These rule files");
  });
});
