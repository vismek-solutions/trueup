import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecordedTest, Results } from "../src/evidence/results.ts";
import { type Project, projectFrom } from "./support/project.ts";
import { INTENT } from "./support/sample.ts";

let project: Project;

beforeEach(() => {
  project = projectFrom("clean");
  project.runTests();
});

afterEach(() => {
  vi.unstubAllEnvs();
  project.discard();
});

const withTest = (change: Partial<RecordedTest>) => (results: Results) => ({
  ...results,
  files: results.files.map((file) => ({ ...file, tests: file.tests.map((test) => ({ ...test, ...change })) })),
});

const DIES_AS_IT_STARTS = `import IntentsReporter from "../../../src/reporter.ts";
const dies = { onTestRunStart: () => process.exit(1) };
export default { test: { reporters: [new IntentsReporter({ outputFile: "results.json" }), dies] } };
`;

const BESIDE_THE_DEFAULT = `import IntentsReporter from "../../../src/reporter.ts";
export default { test: { reporters: ["default", new IntentsReporter({ outputFile: "results.json" })] } };
`;

const LEAVES_A_STRAY_ERROR = `import { expect, it } from "vitest";
it("passes beside an error nobody handles", async () => {
  Promise.reject(new Error("stray"));
  await new Promise((done) => setTimeout(done, 50));
  expect(1).toBe(1);
});
`;

const FAILS = `import { expect, it } from "vitest";
it("is wrong", () => expect(1).toBe(2));
`;

const FAILS_IN_A_HOOK = `import { beforeAll, expect, it } from "vitest";
beforeAll(() => {
  throw new Error("no database");
});
it("[sample/technical] rounds", () => expect(Math.ceil(1.5)).toBe(2));
`;

const ADDS_FOUR_WITHOUT_A_CLAIM =`import { describe, expect, it } from "vitest";
describe("rounding", () => {
  it("goes up", () => expect(Math.ceil(1.5)).toBe(2));
});
it.skip("goes [down]", () => expect(Math.floor(1.5)).toBe(1));
describe("[sample/technical]", () => {
  it("keeps two digits", () => expect((1.5).toFixed(2)).toBe("1.50"));
  it.skip("keeps the sign", () => expect(-1).toBeLessThan(0));
});
`;

describe("checking every claim", () => {
  it("[intents-checker/exit-code] exits with an error as soon as one claim blocks", () => {
    project.write(".intents/other.yaml", `${INTENT.replace("sample", "other")}    check: test\n`);
    expect(project.check().exit).toBe(0);

    for (const blocking of [{ state: "failed" }, { state: "skipped" }, { retries: 1 }] as const) {
      project.rewriteResults(withTest({ state: "passed", retries: 0, ...blocking }));
      expect(project.check().exit).toBe(1);
    }
  });

  it("prints each claim beside the title and the file of its test, and says what nobody checked", () => {
    expect(project.check().said).toBe(`sample
A shopper sees what the basket costs.

  passes      clean: The prices are added up.
              test/price.test.ts
                [sample/clean] adds the prices

  no test     untested: Nothing tests this yet.
                no test names this claim
                fix: write a test with [sample/untested] in its title

  not signed  judged: The total is easy to find.
                a person has to judge this claim, and signing is not supported yet

Every recorded test names a claim or its feature.
1 of 3 claims pass. Nobody has checked whether the tests match the claims.`);
  });

  it("shows technical tests under their feature and counts the unsorted ones, and fails for neither", () => {
    project.write("test/extra.test.ts", ADDS_FOUR_WITHOUT_A_CLAIM);
    project.runTests();
    const listed = project.ask("check", "--results=results.json", "--unsorted");
    const { tests, intents } = JSON.parse(project.ask("check", "--results=results.json", "--json").said);

    expect(project.check()).toMatchObject({
      exit: 0,
      said: expect.stringMatching(
        /\n {2}technical {3}2 tests, 1 passed, 1 skipped\n\n2 of 5 tests are not sorted, .*Add --unsorted to list them\.\n1 of 3 claims pass\..*$/,
      ),
    });
    expect(listed).toMatchObject({
      exit: 0,
      said: expect.stringContaining(`Tests that are not sorted:

test/extra.test.ts
  rounding > goes up
  goes [down] (skipped)

2 of 5 tests are not sorted, because they name no claim and no feature.
1 of 3 claims pass.`),
    });
    expect(tests).toEqual({
      recorded: 5,
      unsorted: [
        {
          file: "test/extra.test.ts",
          tests: [
            { title: "rounding > goes up", state: "passed" },
            { title: "goes [down]", state: "skipped" },
          ],
        },
      ],
      notLoaded: [],
    });
    expect(intents[0].technical).toEqual([
      {
        file: "test/extra.test.ts",
        tests: [
          { title: "[sample/technical] > keeps two digits", state: "passed" },
          { title: "[sample/technical] > keeps the sign", state: "skipped" },
        ],
      },
    ]);
  });

  it("fails for an unsorted test and for a file that did not load once a project asks for it", () => {
    const strict = (...more: string[]) =>
      project.ask("check", "--results=results.json", "--fail-unsorted", ...more);
    expect(strict()).toEqual(project.check());

    project.write("test/extra.test.ts", ADDS_FOUR_WITHOUT_A_CLAIM);
    project.runTests();
    expect(strict()).toMatchObject({
      exit: 1,
      said: expect.stringContaining(`test/extra.test.ts
  rounding > goes up
  goes [down] (skipped)

2 of 5 tests are not sorted, because they name no claim and no feature. --fail-unsorted makes this an error.
  fix: put [<intent>/<claim>] in the title, or [<intent>/technical] for a technical test
1 of 3 claims pass.`),
    });
    expect(JSON.parse(strict("--json").said).blocked).toBe(true);

    project.write("test/extra.test.ts", 'import "./gone.ts";\n');
    project.runTests();
    expect(strict()).toMatchObject({
      exit: 1,
      said: expect.stringContaining(
        "test/extra.test.ts did not load, so its tests are missing here. --fail-unsorted makes this an error.\n",
      ),
    });
  });

  it("names a test file that did not load, and no file that failed after its tests were recorded", () => {
    project.write("test/broken.test.ts", 'import "./gone.ts";\n');
    project.write("test/hook.test.ts", FAILS_IN_A_HOOK);
    project.runTests();
    const { tests } = JSON.parse(project.ask("check", "--results=results.json", "--json").said);

    expect(tests).toEqual({ recorded: 2, unsorted: [], notLoaded: ["test/broken.test.ts"] });
    expect(project.check()).toMatchObject({
      exit: 0,
      said: expect.stringContaining(`Every recorded test names a claim or its feature.
test/broken.test.ts did not load, so its tests are missing here.
1 of 3 claims pass.`),
    });
  });

  it("takes a technical test for no proof of a claim, and a test that names a claim for no technical one", () => {
    project.rewriteResults(withTest({ title: "[sample/clean] [sample/technical] adds the prices" }));
    expect(project.claim("clean")?.status).toBe("passes");
    expect(project.check().said).not.toMatch(/^ {2}technical/m);

    project.write("test/price.test.ts", "export {};\n");
    project.rewriteResults(withTest({ title: "[sample/technical] adds the prices" }));
    expect(project.claim("clean")?.status).toBe("no test");
    expect(project.check().said).toMatch(/^ {2}technical {3}1 test, 1 passed\n\nEvery recorded test names a claim or its feature\.$/m);

    project.rewriteResults(withTest({ title: "adds the prices" }));
    expect(project.check().said).toContain("1 of 1 tests is not sorted, because it names no claim and no feature.");
  });

  it("gives a script the same answer as one object", () => {
    const answer = () => JSON.parse(project.ask("check", "--results=results.json", "--json").said);
    const counted = { problems: [], claims: 3, testsComparedWithClaims: false };

    expect(answer()).toMatchObject({ ...counted, blocked: false, passing: 1 });
    project.rewriteResults(withTest({ state: "failed" }));
    expect(answer()).toMatchObject({ ...counted, blocked: true, passing: 0 });
  });

  it("[intents-checker/no-results] is an error without a recorded test, and calls no claim a pass", () => {
    project.rewriteResults((results) => ({ ...results, files: [] }));
    const empty = project.check();
    project.runTests();
    project.rewriteResults(({ files, ...run }) => ({
      ...run,
      files: files.map((file) => ({ ...file, tests: [] })),
    }));
    const testless = project.check();
    const absent = project.ask("check", "--results=nowhere.json");

    for (const answer of [empty, testless, absent]) {
      expect(answer.exit).toBe(1);
      expect(answer.said).toContain("0 of 3 claims pass");
      expect(answer.said).not.toMatch(/Every recorded test names|not sorted/);
    }
    for (const { said } of [empty, testless]) expect(said).toContain("it holds no recorded test");
    expect(absent.said).toContain("error  nowhere.json\n       there are no recorded test results");
    expect(absent.said).toContain("there are no results to read for this file");
  });

  it("refuses results of a run that was stopped, had stray errors or came from another reporter", () => {
    const refuses = (reason: string): void => {
      const { exit, said } = project.check();
      expect(exit).toBe(1);
      expect(said).toContain(reason);
      expect(said).toContain("0 of 3 claims pass");
    };

    project.write("test/extra.test.ts", LEAVES_A_STRAY_ERROR);
    project.runTests();
    refuses("errors outside any test");

    project.write("test/extra.test.ts", FAILS);
    project.runTests("--bail=1");
    refuses("stopped before it finished");

    project.rewriteResults((results) => ({ ...results, format: "another/1" }) as unknown as Results);
    refuses("not written by this version of the reporter");

    for (const damaged of ["", '{ "format": "trueup', "null"]) {
      project.write("results.json", damaged);
      refuses("not written by this version of the reporter");
    }
  });

  it("reads the project it was asked about when a git hook runs it", () => {
    vi.stubEnv("GIT_DIR", "nowhere");

    expect(project.check().exit).toBe(0);
  });

  it("stops with the reason when git cannot read the project, rather than judging without it", () => {
    project.write(".git/config", "[");
    expect(project.check()).toEqual({
      exit: 1,
      said: expect.stringMatching(/^error {2}\.git\n.*reads the project through git: .*config.*\n.*fix: .*git init.*\n$/),
    });
    expect(project.ask("compare", "--since=HEAD")).toEqual(project.check());
    expect(JSON.parse(project.ask("check", "--results=results.json", "--json").said)).toMatchObject({
      blocked: true,
      problems: [{ says: expect.stringContaining("reads the project through git") }],
    });
    expect(JSON.parse(project.ask("compare", "--since=HEAD", "--json").said)).toEqual({
      version: 1,
      trueupRelease: expect.any(String),
      compared: false,
      problems: [{ file: ".git", says: expect.stringContaining("through git"), fix: expect.stringContaining("git init") }],
    });

    vi.stubEnv("PATH", "");
    expect(project.check()).toMatchObject({ exit: 1, said: expect.stringMatching(/could not run git: .*ENOENT\n.*fix: install git/) });
  });

  it("reads a folder as gone once a file has taken its place, before git is told", () => {
    project.git("add", ".");
    project.replaceFolder("src", "Moved to another place.\n");

    expect(project.claim("clean")).toMatchObject({
      status: "not run",
      findings: [{ says: expect.stringContaining("src/price.ts is not the same") }],
    });
  });

  it.skipIf(process.getuid?.() === 0)("stops at a file nobody may read, rather than judging as if it were gone", () => {
    project.seal("src/price.ts");

    expect(project.check).toThrow(/EACCES.*price\.ts/);
  });

  it("[intents-checker/unknown-claim] is an error when a test title names a claim no intent holds", () => {
    for (const unknown of ["[sample/claen]", "[shop/sample/clean]"]) {
      project.rewriteResults(withTest({ title: `[sample/clean] ${unknown} adds the prices` }));

      expect(project.check()).toMatchObject({
        exit: 1,
        said: expect.stringContaining(`names ${unknown}, and no intent holds that claim
       fix: correct the title or add the claim`),
      });
    }

    project.rewriteResults(withTest({ title: "[smaple/technical] adds the prices" }));
    expect(project.check()).toMatchObject({
      exit: 1,
      said: expect.stringContaining(`names [smaple/technical], and no intent has that name
       fix: correct the name of the feature or write its intent file, then run the tests again`),
    });
  });
});

describe("results older than the code", () => {
  it("shows a claim as not run once covered code or its test has changed, and names the file", () => {
    project.write("README.md", "Nothing the claim covers.\n");
    expect(project.claim("clean")?.status).toBe("passes");

    for (const file of ["src/added.ts", "src/.config/added.ts", "test/price.test.ts"]) {
      project.runTests();
      expect(project.claim("clean")?.status).toBe("passes");
      project.write(file, "export {};\n");
      expect(project.claim("clean")).toMatchObject({
        status: "not run",
        findings: expect.arrayContaining([expect.objectContaining({ says: expect.stringContaining(file) })]),
      });
    }
  });

  it("shows a claim as not run when a test file that names it was left out of the run", () => {
    project.write("test/extra.test.ts", 'it("[sample/clean] adds more prices", () => {});\n');

    expect(project.claim("clean")).toMatchObject({
      status: "not run",
      findings: [
        { status: "passes" },
        {
          file: "test/extra.test.ts",
          says: expect.stringContaining("not in the results"),
          fix: expect.stringMatching(/run the tests with this file included, or take the name out/),
        },
      ],
    });
  });

  it("clears the old results when a run starts, so a run that dies leaves none behind", () => {
    project.write("dies.config.ts", DIES_AS_IT_STARTS);
    project.runTests("--config=dies.config.ts");

    expect(project.check()).toMatchObject({ exit: 1, said: expect.stringContaining("no recorded test results") });
  });

  it("lets the tests run when git cannot read the project, and says that it recorded nothing", () => {
    project.write(".git/config", "[");
    project.write("both.config.ts", BESIDE_THE_DEFAULT);
    const printed = project.runTests("--config=both.config.ts");
    project.write(".git/config", "");

    expect(printed).toMatch(/Tests.*1 passed/);
    expect(printed).toMatch(
      /did not record this test run\.\n.*reads the project through git: .*config.*\n.*To record it, run it in a repository/,
    );
    expect(project.check()).toMatchObject({ exit: 1, said: expect.stringContaining("no recorded test results") });
  });
});
