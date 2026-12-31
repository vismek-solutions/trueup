import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Problem } from "@vismek-solutions/trueup-schema";
import { type Project, projectFrom } from "./support/project.ts";
import { INTENT } from "./support/sample.ts";

let project: Project;

beforeEach(() => {
  project = projectFrom("clean");
  project.runTests();
});

afterEach(() => {
  project.discard();
});

const TERMS = `stock: What the shop keeps in stock.
bag: What holds a basket on the way home.
basket: What a shopper takes from the stock.
old: Not new.
price: What one item costs.
refund: Money given back.
same thing: >
  One item, picked twice.
`;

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
    expect(project.check().said).toContain('fix: set "check" to one of test, person');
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
    expect(refusalsOf(`${VALID}  - { id: technical, says: It rounds., check: test }\n`)).toEqual([
      'claim "technical": [sample/technical] marks a test that proves no claim, so no claim can have this id',
    ]);

    project.write(".intents/sample.yaml", `${VALID}  - { id: next, says: It rounds. }\n`);
    expect(project.check().said).toContain('error  .intents/sample.yaml:8\n       claim "next": it names no kind');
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
    expect(refusalsOf(covering('["src/**", "!src/price.ts"]'))).toEqual([
      '"covers" lists !src/price.ts, and the exclamation mark makes it take in every other file',
    ]);
    project.write(".intents/sample.yaml", covering('["!src/price.ts"]'));
    expect(project.check().said).not.toContain("the exclamation mark");
    expect(refusalsOf(`owner: me\n${VALID}`)).toEqual(['"owner" is not a key it can hold']);
    expect(refusalsOf(`format: 2\n${VALID}`)).toEqual([
      "it is written in format 2, and this version reads format 1",
    ]);
    expect(refusalsOf(VALID.replace("goal: ", "goal: ["))).toContainEqual(
      expect.stringMatching(/^it is not valid YAML: .+ at line \d+, column \d+$/),
    );
  });

  it("refuses a name over 100 characters and a sentence over 1000, where an emoji counts as one", () => {
    const withLengths = (name: number, sentence: number): string => `intent: ${"i".repeat(name)}
goal: "  ${"😀".repeat(sentence)}  "
covers: ["src/**"]
claims:
  - id: ${"c".repeat(name)}
    says: "  ${"s".repeat(sentence)}  "
    check: test
`;

    project.write(".intents/longest.yaml", withLengths(100, 1000));
    expect(project.ask("show", "i".repeat(100)).exit).toBe(0);
    expect(refusalsOf(withLengths(101, 1001), ".intents/longest.yaml")).toEqual([
      '"intent" has 101 characters, and it can have 100 at most',
      '"goal" has 1001 characters, and it can have 1000 at most',
      `claim "${"c".repeat(101)}": "id" has 101 characters, and it can have 100 at most`,
      `claim "${"c".repeat(101)}": "says" has 1001 characters, and it can have 1000 at most`,
    ]);
  });

  it("takes a promise written before its code, until a test names it", () => {
    const planned = VALID.replace("sample", "refunds").replace("src/**", "src/refunds/**");
    const untested = "  - { id: later, says: The shopper hears of the refund., check: test }\n";
    project.write(".intents/refunds.yaml", `${planned}${untested}`);
    expect(project.check()).toMatchObject({ exit: 0, said: expect.stringMatching(/no test +clean/) });
    expect(project.ask("show", "refunds").exit).toBe(0);

    project.write("test/refunds.test.ts", 'it("[refunds/clean] gives the money back", () => {});\n');
    expect(project.ask("show", "refunds")).toMatchObject({
      exit: 1,
      said: expect.stringContaining('"covers" names src/refunds/**, and no file matches it'),
    });
  });

  it("refuses a list of terms that leaves a word unexplained", () => {
    const refusalsOfTerms = (text: string) => refusalsOf(text, ".intents/terms.yaml");

    expect(refusalsOfTerms("basket:\n")).toEqual(['"basket" has no sentence that explains it']);
    expect(refusalsOfTerms("- basket: What a shopper is about to buy.\n")).toEqual(["it explains no word"]);
    expect(refusalsOfTerms("basket: One thing.\nbasket: Another thing.\n")).toEqual([
      expect.stringMatching(/^it is not valid YAML: .+ at line \d+, column \d+$/),
    ]);

    project.remove(".intents/terms.yaml");
    expect(refusalsOf(TERMS, ".intents/terms.yml")).toEqual([
      "the list of terms is read only from .intents/terms.yaml",
    ]);
  });

  it("refuses two files that describe the same intent, whatever folder each is in", () => {
    project.write(".intents/shop/basket/copy.yml", `${INTENT}    check: test\n`);

    expect(project.check()).toMatchObject({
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
    expect(project.ask("show", "smaple")).toMatchObject({ exit: 1, said: 'no intent is called "smaple"' });
  });

  it("counts the technical tests of a feature, and lists their titles when asked to", () => {
    const listing = (name: string, results: string): string =>
      project.ask("show", name, "--technical", `--results=${results}`).said;
    expect(listing("sample", "results.json")).toContain("\n  technical   0 tests\n");

    project.write(
      "test/rounding.test.ts",
      `import { expect, it } from "vitest";
it("[sample/technical] rounds up", () => expect(Math.ceil(1.5)).toBe(2));
it.skip("[sample/technical] rounds down", () => {});
`,
    );
    project.runTests();
    const counted = project.ask("show", "sample", "--results=results.json").said;
    expect(counted).toContain("\n  technical   2 tests, 1 passed, 1 skipped\n");
    expect(counted).not.toContain("rounds up");
    expect(listing("sample", "results.json")).toContain(`
  technical   2 tests, 1 passed, 1 skipped
              test/rounding.test.ts
                [sample/technical] rounds up
                [sample/technical] rounds down (skipped)
`);

    project.write("notes.json", "{}");
    project.write(".intents/planned.yaml", `${INTENT.replace("sample", "planned")}    check: test\n`);
    expect(listing("planned", "notes.json")).toContain(
      "The technical tests are not listed, because no test results were read.",
    );
  });

  it("says why claims with a test show as not run when it read no results", () => {
    const untested = `${INTENT.replace("sample", "planned").replace("clean", "later")}    check: test\n`;
    project.write(".intents/planned.yaml", untested);
    project.write("notes.json", "{}");

    const { exit, said } = project.ask("show");
    expect(exit).toBe(0);
    expect(said).toMatch(/not run +clean/);
    expect(said).toContain(`
A claim with a test shows as not run, because no test results were read.
  --results: no file was given
  To see how its tests went, add --results=<path>, with the file the trueup-intents reporter wrote.`);
    expect(project.ask("show", "sample", "--results=notes.json").said).toContain(
      "  notes.json: it was not written by this version of the reporter\n",
    );
    expect(project.ask("show", "planned").said).not.toContain("no test results were read");
    expect(project.ask("show", "sample", "--results=results.json").said).not.toContain("no test results were read");
  });

  it("names a test file whose claim no intent holds, when half of the name fits a claim without a test", () => {
    const naming = (...tags: string[]) => tags.map((tag) => `it("${tag} is a title", () => {});\n`).join("");
    const note = "no intent holds, so a test title may hold a typing mistake.";
    const misnamed = ["[sample/untestd]", "[sample/untestd]", "[smaple/untested]"];
    project.write("test/other.test.ts", naming(...misnamed, "[smaple/clean]", "[shop/later]"));
    project.write(".intents/planned.yaml", `${INTENT.replace("sample", "planned").replace("clean", "soon")}    check: test\n`);

    const { exit, said } = project.ask("show", "sample", "--results=results.json");
    expect(exit).toBe(0);
    expect(said).toMatch(/no test +untested/);
    expect(said.endsWith(`
These files name a claim that ${note}
  test/other.test.ts: [sample/untestd]
  test/other.test.ts: [smaple/untested]
`)).toBe(true);
    expect(project.ask("show", "--results=results.json").said).toContain(note);
    expect(project.ask("show", "planned").said).not.toContain(note);

    project.write(".intents/planned.yaml", "intent: smaple\n");
    expect(project.ask("show", "sample").said).not.toContain(note);
  });

  it("prints what the feature is about, and explains the words it uses and no others", () => {
    const about = "about: >\n  Two Bags can hold\n  the same thing.\n";
    project.write(".intents/sample.yaml", `${INTENT.replace("covers:", `${about}covers:`)}    check: test\n`);
    project.write(".intents/terms.yaml", TERMS);

    expect(project.ask("show", "sample", "--results=results.json")).toEqual({
      exit: 0,
      said: `sample
A shopper sees what the basket costs.

Two Bags can hold the same thing.

  passes      clean: The prices are added up.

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
      "show does not take --unsorted": ["show", "--unsorted"],
      "show --technical needs --results=<path>": ["show", "--technical"],
      "check does not take --technical": ["check", "--results=results.json", "--technical"],
      "compare needs --since=<commit>": ["compare"],
      "compare reads every intent, so it does not take sample": ["compare", "sample", "--since=HEAD"],
      "compare does not take --results": ["compare", "--since=HEAD", "--results=results.json"],
      "unrecognised: --result=x": ["check", "--result=x"],
      "unrecognised: --jsonl": ["check", "--jsonl"],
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
