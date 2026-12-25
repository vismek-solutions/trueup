import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecordedTest, Results } from "../src/evidence/results.ts";
import type { Problem } from "../src/intent/model.ts";
import { type Answer, type Project, projectFrom } from "./support/project.ts";

let project: Project;

beforeEach(() => {
  project = projectFrom("clean");
  project.runTests();
});

afterEach(() => {
  vi.unstubAllEnvs();
  project.discard();
});

const check = (): Answer => project.ask("check", "--results=results.json");

const withTest = (change: Partial<RecordedTest>) => (results: Results) => ({
  ...results,
  files: results.files.map((file) => ({ ...file, tests: file.tests.map((test) => ({ ...test, ...change })) })),
});

const INTENT = `intent: sample
goal: A shopper sees what the basket costs.
covers: ["src/**"]
claims:
  - id: clean
    says: The prices are added up.
`;

const TERMS = `stock: What the shop keeps in stock.
bag: What holds a basket on the way home.
basket: What a shopper takes from the stock.
old: Not new.
price: What one item costs.
refund: Money given back.
same thing: >
  One item, picked twice.
`;

const DIES_AS_IT_STARTS = `import IntentsReporter from "../../../src/reporter.ts";
const dies = { onTestRunStart: () => process.exit(1) };
export default { test: { reporters: [new IntentsReporter({ outputFile: "results.json" }), dies] } };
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

describe("checking every claim", () => {
  it("[intents-checker/exit-code] exits with an error as soon as one claim blocks", () => {
    project.write(".intents/other.yaml", `${INTENT.replace("sample", "other")}    check: test\n`);
    expect(check().exit).toBe(0);

    for (const blocking of [{ state: "failed" }, { state: "skipped" }, { retries: 1 }] as const) {
      project.rewriteResults(withTest({ state: "passed", retries: 0, ...blocking }));
      expect(check().exit).toBe(1);
    }
  });

  it("prints each claim beside the title and the file of its test, and says what nobody checked", () => {
    expect(check().said).toBe(`sample
A shopper sees what the basket costs.

  passes      clean: The prices are added up.
              test/price.test.ts
                [sample/clean] adds the prices

  no test     untested: Nothing tests this yet.
                no test names this claim
                fix: write a test with [sample/untested] in its title

  not signed  judged: The total is easy to find.
                a person has to judge this claim, and signing is not supported yet

1 of 3 claims pass. Nobody has checked whether the tests match the claims.`);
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
    const empty = check();
    project.runTests();
    project.rewriteResults(({ files, ...run }) => ({
      ...run,
      files: files.map((file) => ({ ...file, tests: [] })),
    }));
    const testless = check();
    const absent = project.ask("check", "--results=nowhere.json");

    for (const answer of [empty, testless, absent]) {
      expect(answer.exit).toBe(1);
      expect(answer.said).toContain("0 of 3 claims pass");
    }
    for (const { said } of [empty, testless]) expect(said).toContain("it holds no recorded test");
    expect(absent.said).toContain("error  nowhere.json\n       there are no recorded test results");
    expect(absent.said).toContain("there are no results to read for this file");
  });

  it("refuses results of a run that was stopped, had stray errors or came from another reporter", () => {
    const refuses = (reason: string): void => {
      const { exit, said } = check();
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

    expect(check().exit).toBe(0);
  });

  it("stops with the reason when git cannot read the project, rather than judging without it", () => {
    project.write(".git/config", "[");
    expect(check()).toEqual({
      exit: 1,
      said: expect.stringMatching(/^error {2}\.git\n.*reads the project through git: .*config.*\n.*fix: .*git init.*\n$/),
    });
    expect(project.ask("compare", "--since=HEAD")).toEqual(check());
    expect(JSON.parse(project.ask("check", "--results=results.json", "--json").said)).toMatchObject({
      blocked: true,
      problems: [{ says: expect.stringContaining("reads the project through git") }],
    });

    vi.stubEnv("PATH", "");
    expect(check()).toMatchObject({ exit: 1, said: expect.stringMatching(/could not run git: .*ENOENT\n.*fix: install git/) });
  });

  it.skipIf(process.getuid?.() === 0)("stops at a file nobody may read, rather than judging as if it were gone", () => {
    project.seal("src/price.ts");

    expect(check).toThrow(/EACCES.*price\.ts/);
  });

  it("[intents-checker/unknown-claim] is an error when a test title names a claim no intent holds", () => {
    for (const unknown of ["[sample/claen]", "[shop/sample/clean]"]) {
      project.rewriteResults(withTest({ title: `[sample/clean] ${unknown} adds the prices` }));

      expect(check()).toMatchObject({
        exit: 1,
        said: expect.stringContaining(`names ${unknown}, and no intent holds that claim
       fix: correct the title or add the claim`),
      });
    }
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
          fix: "run the tests with this file included",
        },
      ],
    });
  });

  it("clears the old results when a run starts, so a run that dies leaves none behind", () => {
    project.write("dies.config.ts", DIES_AS_IT_STARTS);
    project.runTests("--config=dies.config.ts");

    expect(check()).toMatchObject({ exit: 1, said: expect.stringContaining("no recorded test results") });
  });
});

describe("reading an intent file", () => {
  const refusalsOf = (text: string, file = ".intents/sample.yaml"): readonly string[] => {
    project.write(file, text);
    const { exit, said } = project.ask("check", "--results=results.json", "--json");
    const problems: readonly Problem[] = JSON.parse(said).problems;
    expect(exit).toBe(1);
    expect(problems.filter((problem) => problem.file !== file || problem.fix === "")).toEqual([]);
    return problems.map(({ says }) => says);
  };

  const NO_NAME = '"intent" is missing or is not a plain name';
  const NO_GOAL = '"goal" is missing or empty';
  const NO_PATH = '"covers" holds no path';
  const NO_CLAIM = '"claims" holds no claim';
  const VALID = `${INTENT}    check: test\n`;

  it("[intents-checker/check-required] refuses a claim that names no kind of check", () => {
    expect(refusalsOf(INTENT)).toEqual(['claim "clean": it names no kind of check']);
    expect(refusalsOf(`${INTENT}    check: maybe\n`)).toEqual(['claim "clean": it names the check "maybe"']);
    expect(check().said).toContain('fix: set "check" to one of test, person');
  });

  it("refuses what would leave a claim without a clear meaning", () => {
    const listing = (claims: string): string => VALID.replace(/claims:.*/s, `claims: ${claims}\n`);
    const unnamed = (position: number): readonly string[] => [
      `claim number ${position}: "id" is missing or is not a plain name`,
      `claim number ${position}: "says" is missing or empty`,
      `claim number ${position}: it names no kind of check`,
    ];

    expect(refusalsOf(`${VALID}  - { id: clean, says: The same name again., check: test }\n`)).toEqual([
      'two claims are called "clean"',
    ]);
    expect(refusalsOf(listing("[]"))).toEqual([NO_CLAIM]);
    expect(refusalsOf(listing("[{}, {}]"))).toEqual([...unnamed(1), ...unnamed(2)]);
    expect(refusalsOf(`${VALID}    command: rm\n`)).toEqual([
      'claim "clean": "command" is not a key it can hold',
    ]);
  });

  it("refuses a file that does not say which feature it describes, or where its code is", () => {
    const covering = (paths: string): string => VALID.replace('["src/**"]', paths);

    for (const text of ["", "only a sentence"]) {
      expect(refusalsOf(text)).toEqual([NO_NAME, NO_GOAL, NO_PATH, NO_CLAIM]);
    }
    for (const name of ["sign in", "Sign-in"]) {
      expect(refusalsOf(VALID.replace("sample", name))).toEqual([NO_NAME]);
    }
    expect(refusalsOf(VALID.replace(/goal: .*/, 'goal: " "'))).toEqual([NO_GOAL]);
    expect(refusalsOf(VALID.replace("covers:", "about:\ncovers:"))).toEqual(['"about" is empty']);
    for (const paths of ["[]", '["src/**", 3]', "src/**"]) {
      expect(refusalsOf(covering(paths))).toEqual([NO_PATH]);
    }
    expect(refusalsOf(covering('["source/**", "src/**"]'))).toEqual([
      '"covers" names source/**, and no file matches it',
    ]);
    expect(refusalsOf(`owner: me\n${VALID}`)).toEqual(['"owner" is not a key it can hold']);
    expect(refusalsOf(VALID.replace("goal: ", "goal: ["))).toContainEqual(
      expect.stringMatching(/^it is not valid YAML: .+$/),
    );
  });

  it("refuses a list of terms that leaves a word unexplained", () => {
    const refusalsOfTerms = (text: string) => refusalsOf(text, ".intents/terms.yaml");

    expect(refusalsOfTerms("basket:\n")).toEqual(['"basket" has no sentence that explains it']);
    expect(refusalsOfTerms("- basket: What a shopper is about to buy.\n")).toEqual(["it explains no word"]);
    expect(refusalsOfTerms("basket: One thing.\nbasket: Another thing.\n")).toEqual([
      expect.stringMatching(/^it is not valid YAML: .+$/),
    ]);

    project.remove(".intents/terms.yaml");
    expect(refusalsOf(TERMS, ".intents/terms.yml")).toEqual([
      "the list of terms is read only from .intents/terms.yaml",
    ]);
  });

  it("refuses two files that describe the same intent, whatever folder each is in", () => {
    project.write(".intents/shop/basket/copy.yml", `${INTENT}    check: test\n`);

    expect(check()).toMatchObject({
      exit: 1,
      said: expect.stringContaining(`error  .intents/shop/basket/copy.yml
       .intents/sample.yaml already describes the intent "sample"
       fix: give one of the two another name
`),
    });
  });

  it("asks for a first file when the project holds no intent", () => {
    project.remove(".intents/sample.yaml");
    project.write(".intents/sample.yaml.old", VALID);
    project.write("docs/.intents/sample.yaml", VALID);

    expect(project.ask("show")).toEqual({
      exit: 1,
      said: `error  .intents
       there is no intent file here
       fix: write one YAML file for each feature, such as .intents/sign-in.yaml
`,
    });
  });
});

describe("showing an intent", () => {
  it("prints the goal and the status of each claim, and needs no results to do so", () => {
    expect(project.ask("show", "sample", "--results=results.json")).toEqual({
      exit: 0,
      said: `sample
A shopper sees what the basket costs.

  passes      clean: The prices are added up.
  no test     untested: Nothing tests this yet.
  not signed  judged: The total is easy to find.
`,
    });
    expect(project.ask("show").said).toMatch(/not run +clean/);
    expect(project.ask("show", "smaple")).toMatchObject({ exit: 1, said: 'no intent is called "smaple"' });
  });

  it("prints what the feature is about, and explains the words it uses and no others", () => {
    const about = "about: >\n  Two Bags can hold\n  the same thing.\n";
    project.write(".intents/sample.yaml", `${INTENT.replace("covers:", `${about}covers:`)}    check: test\n`);
    project.write(".intents/terms.yaml", TERMS);

    expect(project.ask("show", "sample")).toEqual({
      exit: 0,
      said: `sample
A shopper sees what the basket costs.

Two Bags can hold the same thing.

  not run     clean: The prices are added up.

terms
  bag: What holds a basket on the way home.
  basket: What a shopper takes from the stock.
  price: What one item costs.
  same thing: One item, picked twice.
  stock: What the shop keeps in stock.
`,
    });
  });

  it("refuses arguments it does not know, rather than ignoring them", () => {
    const help = project.ask("--help").said;
    const misused = {
      "check needs --results=<path>": ["check"],
      "check reads every intent, so it does not take sample other": ["check", "sample", "other"],
      "show takes one intent, not sample other": ["show", "sample", "other"],
      "show does not take --json": ["show", "--json"],
      "compare needs --since=<commit>": ["compare"],
      "compare reads every intent, so it does not take sample": ["compare", "sample", "--since=HEAD"],
      "compare does not take --results": ["compare", "--since=HEAD", "--results=results.json"],
      "unrecognised: --result=x": ["check", "--result=x"],
      "unrecognised: prove": ["prove"],
    };

    expect(help).toContain("usage: trueup intents show");
    for (const argv of [["--help"], ["show", "--help"], []]) {
      expect(project.ask(...argv)).toEqual({ exit: 0, said: help });
    }
    for (const [complaint, argv] of Object.entries(misused)) {
      expect(project.ask(...argv)).toEqual({ exit: 4, said: `${complaint}\n\n${help}` });
    }
  });
});
