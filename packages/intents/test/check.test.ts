import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecordedTest, Results } from "../src/evidence/results.ts";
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
    expect(check().exit).toBe(0);

    for (const blocking of [{ state: "failed" }, { state: "skipped" }, { retries: 1 }] as const) {
      project.rewriteResults(withTest({ state: "passed", retries: 0, ...blocking }));
      expect(check().exit).toBe(1);
    }
  });

  it("prints each claim beside the title and the file of its test, and says what nobody checked", () => {
    const { said } = check();

    expect(said).toMatch(/passes +clean: The prices are added up\.\n +test\/price\.test\.ts\n +\[sample\/clean\] adds/);
    expect(said).toContain("write a test with [sample/untested] in its title");
    expect(said).toMatch(/1 of 3 claims pass\. Nobody has checked whether the tests match the claims\.$/);
  });

  it("[intents-checker/no-results] is an error without a recorded test, and calls no claim a pass", () => {
    project.rewriteResults((results) => ({ ...results, files: [] }));
    const empty = check();
    const absent = project.ask("check", "--results=nowhere.json");

    for (const answer of [empty, absent]) {
      expect(answer.exit).toBe(1);
      expect(answer.said).toContain("0 of 3 claims pass");
    }
    expect(empty.said).toContain("it holds no recorded test");
    expect(absent.said).toContain("there are no recorded test results");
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
  });

  it("reads the project it was asked about when a git hook runs it", () => {
    vi.stubEnv("GIT_DIR", "nowhere");

    expect(check().exit).toBe(0);
  });

  it("[intents-checker/unknown-claim] is an error when a test title names a claim no intent holds", () => {
    for (const unknown of ["[sample/claen]", "[shop/sample/clean]"]) {
      project.rewriteResults(withTest({ title: `[sample/clean] ${unknown} adds the prices` }));

      expect(check()).toMatchObject({ exit: 1, said: expect.stringContaining(`names ${unknown}`) });
    }
  });
});

describe("results older than the code", () => {
  it("shows a claim as not run once covered code or its test has changed, and names the file", () => {
    project.write("README.md", "Nothing the claim covers.\n");
    expect(project.claim("clean")?.status).toBe("passes");

    for (const file of ["src/added.ts", "test/price.test.ts"]) {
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
      findings: [{ status: "passes" }, { file: "test/extra.test.ts", says: expect.stringContaining("not in the results") }],
    });
  });

  it("clears the old results when a run starts, so a run that dies leaves none behind", () => {
    project.write("dies.config.ts", DIES_AS_IT_STARTS);
    project.runTests("--config=dies.config.ts");

    expect(check()).toMatchObject({ exit: 1, said: expect.stringContaining("no recorded test results") });
  });
});

describe("reading an intent file", () => {
  const refusalOf = (text: string): string => {
    project.write(".intents/sample.yaml", text);
    const { exit, said } = check();
    expect(exit).toBe(1);
    return said;
  };

  it("[intents-checker/check-required] refuses a claim that names no kind of check", () => {
    expect(refusalOf(INTENT)).toContain('claim "clean": it names no kind of check');
    expect(refusalOf(`${INTENT}    check: maybe\n`)).toContain('claim "clean": it names the check "maybe"');
  });

  it("refuses what would leave a claim without a clear meaning", () => {
    const valid = `${INTENT}    check: test\n`;
    const twice = `${valid}  - { id: clean, says: The same name again., check: test }\n`;

    expect(refusalOf(twice)).toContain('two claims are called "clean"');
    expect(refusalOf(`${valid}    command: rm\n`)).toContain('"command" is not a key it can hold');
    expect(refusalOf(valid.replace("src/**", "source/**"))).toContain("names source/**, and no file matches it");
    expect(refusalOf(valid.replace("goal: ", "goal: ["))).toContain("it is not valid YAML");
    expect(refusalOf(valid.replace("covers:", "about:\ncovers:"))).toContain('"about" is empty');
    expect(refusalOf("")).toContain('"claims" holds no claim');
  });

  it("refuses a list of terms that leaves a word unexplained", () => {
    const refusalOfTerms = (text: string): string => {
      project.write(".intents/terms.yaml", text);
      const { exit, said } = project.ask("show");
      expect(exit).toBe(1);
      return said;
    };

    expect(refusalOfTerms("basket:\n")).toContain('"basket" has no sentence that explains it');
    expect(refusalOfTerms("- basket: What a shopper is about to buy.\n")).toContain("it explains no word");
    expect(refusalOfTerms("basket: One thing.\nbasket: Another thing.\n")).toContain("it is not valid YAML");
  });

  it("refuses two files that describe the same intent, whatever folder each is in", () => {
    project.write(".intents/shop/basket/copy.yml", `${INTENT}    check: test\n`);

    expect(check()).toMatchObject({ exit: 1, said: expect.stringContaining('already describes the intent "sample"') });
  });
});

describe("showing an intent", () => {
  it("prints the goal and the status of each claim, and needs no results to do so", () => {
    expect(project.ask("show", "sample", "--results=results.json")).toMatchObject({
      exit: 0,
      said: expect.stringMatching(/A shopper sees what the basket costs\..*passes +clean/s),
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
    const misused = [["check"], ["check", "sample"], ["check", "--result=x"], ["show", "--json"], ["prove"]];
    for (const argv of misused) expect(project.ask(...argv).exit).toBe(4);
  });
});
