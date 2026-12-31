import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runActivate } from "../../src/cli/activate/run.ts";
import { EXIT_BAD_RULEBOOK, EXIT_CLEAN, EXIT_NO_CONFIG } from "../../src/cli/command.ts";
import { runCli } from "../../src/cli/main.ts";
import {
  copyOfFixture,
  discard,
  discardTemporaryProjects,
  fixtureAt,
  temporaryProject,
  yamlOf,
} from "../support/fixtures.ts";
import { wrote } from "../support/repository.ts";
import { findingsIn, messagesIn, reportForConfig } from "../support/report.ts";

const APP = { zones: [{ name: "app", patterns: ["src/**"] }] };
const ZONED = { "src/a.ts": "export const a = 1;\n" };

afterEach(() => {
  vi.unstubAllEnvs();
  discardTemporaryProjects();
});

const reportIn = (project: string) => reportForConfig(join(project, "trueup.yaml"));

const refusalIn = async (project: string): Promise<string> =>
  reportIn(project).then(
    () => "",
    (failure: unknown) => (failure as Error).message.replaceAll(project, "<project>"),
  );

const ruleNamed = (...names: readonly string[]): string =>
  names
    .map(
      (name, at) =>
        `export const rule${at} = { name: "${name}", guidance: "Do not.", check: () => [{ message: "${name} found it" }] };\n`,
    )
    .join("");

const withRule = (use: string, rule: Readonly<Record<string, string>>): string =>
  temporaryProject({ ...ZONED, ...rule, "trueup.yaml": yamlOf({ ...APP, rules: [{ use }] }) });

const INSTALLED = "node_modules/@acme/rules";

const installed = (version: string, at = ""): Readonly<Record<string, string>> => ({
  [`${at}${INSTALLED}/package.json`]: JSON.stringify({
    name: "@acme/rules",
    version,
    type: "module",
    exports: { "./no-raw-sql": "./no-raw-sql.js", "./typed": "./typed.ts" },
  }),
  [`${at}${INSTALLED}/no-raw-sql.js`]: ruleNamed("no-raw-sql"),
  [`${at}${INSTALLED}/typed.ts`]: ruleNamed("typed"),
});

const MEMBER_FILES = ["", "packages/lib/", "packages/ui/", "apps/docs/"];

describe("a project configured by trueup.yaml", () => {
  it("is checked as the same settings in trueup.config.ts are, its packages included", async () => {
    const original = fixtureAt("federated");
    const copy = copyOfFixture("federated");
    const rewritten = MEMBER_FILES.map(async (folder) => {
      const { default: config } = await import(join(original, folder, "trueup.config.ts"));
      rmSync(join(copy, folder, "trueup.config.ts"));
      wrote(copy, `${folder}trueup.yaml`, yamlOf(config));
    });

    try {
      await Promise.all(rewritten);
      const expected = await reportForConfig(join(original, "trueup.config.ts"));
      const actual = await reportIn(copy);

      expect(expected.claims.flatMap((claim) => claim.findings)).not.toEqual([]);
      expect(JSON.stringify(actual).replaceAll(copy, original)).toBe(JSON.stringify(expected));
    } finally {
      discard(copy);
    }
  });

  it("runs the one rule a file of the repository exports, under any name and however often", async () => {
    const twice = `${ruleNamed("once")}export default rule0;\n`;
    const report = await reportIn(withRule("./rules/once.ts", { "rules/once.ts": twice }));

    expect(messagesIn(report, "once")).toEqual(["once found it"]);
  });

  it("runs a rule from an installed package", async () => {
    const report = await reportIn(withRule("@acme/rules/no-raw-sql", installed("2.1.0")));

    expect(messagesIn(report, "no-raw-sql")).toEqual(["no-raw-sql found it"]);
  });

  it("refuses a rule that names no single rule it can run, and says which one", async () => {
    const refused = async (use: string, files: Readonly<Record<string, string>> = {}): Promise<string> =>
      refusalIn(withRule(use, files));
    const at = "<project>/trueup.yaml: the rule";

    expect(await refused("./rules/two.ts", { "rules/two.ts": ruleNamed("one", "two") })).toBe(
      `${at} ./rules/two.ts exports 2 rules: one, two. Give each rule a file of its own.`,
    );
    expect(await refused("./rules/none.ts", { "rules/none.ts": "export const name = 1;\n" })).toContain(
      `${at} ./rules/none.ts exports no rule.`,
    );
    expect(await refused("./rules/gone.ts")).toContain(`${at} ./rules/gone.ts is not a file.`);
    expect(await refused("@acme/gone/rule")).toContain(`${at} @acme/gone/rule is in no installed package.`);
    expect(await refused("@acme/rules/typed", installed("2.1.0"))).toContain(
      `${at} @acme/rules/typed is TypeScript inside an installed package`,
    );
  });

  it("runs a rule of the main folder in a package, and no file outside the project", async () => {
    const namedBy = (...uses: readonly string[]): string =>
      temporaryProject({
        "outside.ts": ruleNamed("outside"),
        "project/src/a.ts": "export const a = 1;\n",
        "project/rules/shared.ts": ruleNamed("shared"),
        "project/trueup.yaml": yamlOf({ members: ["packages/*"], ...APP }),
        "project/packages/lib/src/a.ts": "export const a = 1;\n",
        "project/packages/lib/trueup.yaml": yamlOf({ ...APP, rules: uses.map((use) => ({ use })) }),
      });
    const inside = join(namedBy("../../rules/shared.ts"), "project");
    const outside = join(namedBy("../../../outside.ts"), "project");

    expect(messagesIn(await reportIn(inside), "lib/shared")).toEqual(["shared found it"]);
    expect(await refusalIn(outside)).toBe(
      "<project>/packages/lib/trueup.yaml: the rule ../../../outside.ts lies outside the project." +
        " Move the file below the folder of the main configuration, or install the rule as a package.",
    );
  });

  it("reports a package of rules whose installed version is not the agreed one, or that is missing", async () => {
    const project = withRule("@acme/rules/no-raw-sql", installed("2.1.0"));
    const said = async (rulePackages: Record<string, string>): Promise<readonly string[]> => {
      wrote(project, "trueup.yaml", yamlOf({ ...APP, rules: [{ use: "@acme/rules/no-raw-sql" }], rulePackages }));
      return messagesIn(await reportIn(project), "every-rule-package-has-the-agreed-version");
    };

    expect(await said({ "@acme/rules": "^2.0.0" })).toEqual([]);
    expect(await said({ "@acme/rules": "1.0.0" })).toEqual(["asks for @acme/rules 1.0.0, but 2.1.0 is installed"]);
    expect(await said({ "@acme/other": "1.0.0" })).toEqual([
      "asks for @acme/other 1.0.0, but the package is not installed",
    ]);
    expect(await said({ "@acme/rules": "latest" })).toEqual([
      "asks for @acme/rules latest, which is not a version or a range of versions",
    ]);
  });

  it("holds the version that each package of a workspace installed for itself", async () => {
    const project = temporaryProject({
      ...installed("2.0.0"),
      ...installed("1.0.0", "packages/lib/"),
      "trueup.yaml": yamlOf({ members: ["packages/*"], rulePackages: { "@acme/rules": "^2.0.0" } }),
      "packages/lib/trueup.yaml": yamlOf({ ...APP, rules: [{ use: "@acme/rules/no-raw-sql" }] }),
    });

    expect(messagesIn(await reportIn(project), "every-rule-package-has-the-agreed-version")).toEqual([
      "asks for @acme/rules ^2.0.0, but 1.0.0 is installed",
    ]);
  });

  it("names the file and the line of each mistake in the settings", async () => {
    const written = "zones:\n  - name: core\n    pattern: [src/**]\n";

    expect((await refusalIn(temporaryProject({ "trueup.yaml": written }))).split("\n")).toEqual([
      expect.stringMatching(/^<project>\/trueup\.yaml:2: "zones\[0\]\.patterns" is missing\. Add the key with /),
      expect.stringMatching(/^<project>\/trueup\.yaml:3: "zones\[0\]\.pattern" is not a key of /),
    ]);
  });

  it("asks for an update of trueup when the format is newer than it reads", async () => {
    const project = temporaryProject({ "trueup.yaml": JSON.stringify({ format: 2, anything: true }) });

    expect(await refusalIn(project)).toBe(
      "<project>/trueup.yaml is written in format 2, and this version of trueup reads up to format 1. Update trueup.",
    );
  });
});

const saidBy = async (run: typeof runCli, cwd: string): Promise<{ code: number; said: string }> => {
  const lines: string[] = [];
  const code = await run({ cwd, argv: [], write: (line) => lines.push(line) });
  return { code, said: lines.join("\n") };
};

describe("a file named trueup.yml", () => {
  it("is refused with the name to give it, at the root and in a package", async () => {
    const alone = await saidBy(runCli, temporaryProject({ "trueup.yml": yamlOf(APP) }));
    const inPackage = await saidBy(
      runCli,
      temporaryProject({ "trueup.yaml": yamlOf({ members: ["packages/*"] }), "packages/lib/trueup.yml": yamlOf(APP) }),
    );

    expect(alone.code).toBe(EXIT_NO_CONFIG);
    expect(inPackage.code).toBe(EXIT_BAD_RULEBOOK);
    for (const { said } of [alone, inPackage]) expect(said).toContain("Rename it to trueup.yaml.");
  });
});

describe("trueup.yaml beside trueup.config.ts", () => {
  it("is not in force, which a check and the session block both say", async () => {
    const project = temporaryProject({
      ...ZONED,
      "trueup.config.ts": `export default ${JSON.stringify(APP)};\n`,
      "trueup.yaml": yamlOf({ zones: [{ name: "other", patterns: ["lib/**"] }] }),
    });
    const notice =
      "trueup.yaml is not in force: trueup.config.ts counts while both files are there." +
      " Delete trueup.config.ts to switch to the new file.";

    const checked = await saidBy(runCli, project);
    const activated = await saidBy(runActivate, project);

    expect(checked.code, "the older file counts, under which src is zoned").toBe(EXIT_CLEAN);
    expect(checked.said).toContain(notice);
    expect(activated.said).toContain(`<not-in-force>\n${notice}\n</not-in-force>`);
    expect(activated.said).toContain("* app, 1 file");
  });
});

describe("a package's trueup.yaml that members does not name", () => {
  const unreadWith = async (zones: readonly object[]): Promise<readonly string[]> => {
    const project = temporaryProject({
      "trueup.yaml": yamlOf({ members: ["packages/*"], zones }),
      "packages/lib/trueup.yaml": yamlOf(APP),
      "apps/site/trueup.yaml": yamlOf(APP),
    });
    const findings = findingsIn(await reportIn(project), "every-file-belongs-to-a-zone");
    return findings.map(({ file, message }) => `${file?.replace(`${project}/`, "")} ${message}`);
  };

  it("is reported as unread, unless a zone covers the file", async () => {
    expect(await unreadWith([])).toEqual(["apps/site/trueup.yaml is a rulebook that the root rulebook does not read"]);
    expect(await unreadWith([{ name: "apps", patterns: ["apps/**"] }])).toEqual([]);
  });
});

describe("a runner that trueup.yaml lets write", () => {
  const pageAfter = async (write: boolean, ci: string | undefined): Promise<string> => {
    vi.stubEnv("CI", ci);
    const command = [process.execPath, fixtureAt("fake-tool/biome.mjs"), "repairs"];
    const project = temporaryProject({
      "page.ts": "original\n",
      "trueup.yaml": yamlOf({
        zones: [{ name: "all", patterns: ["**"] }],
        runners: [{ use: "biome", command, write }],
      }),
    });

    await reportIn(project);
    return readFileSync(join(project, "page.ts"), "utf8");
  };

  it("repairs files only when asked to and while CI is not set", async () => {
    expect(await pageAfter(true, undefined)).toBe("repaired\n");
    expect(await pageAfter(true, "true")).toBe("original\n");
    expect(await pageAfter(false, undefined)).toBe("original\n");
  });
});
