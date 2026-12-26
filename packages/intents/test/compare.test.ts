import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Answer, type Project, projectFrom } from "./support/project.ts";

const INTENT = ".intents/sample.yaml";
const TERMS = ".intents/terms.yaml";
const TESTS = "test/price.test.ts";

const PROMISES = `intent: sample
goal: A shopper sees what the basket costs in €.
covers: ["src/**"]
claims:
  - id: clean
    says: The prices are added up.
    check: test
  - id: judged
    says: The total is easy to find.
    check: person
`;

const EXPLAINED = "price: What one item costs.\nrefund: Money given back.\n";

const TESTED = `it("[sample/clean] adds two prices", () => {});
it("[sample/clean] adds no price", () => {});
`;

const COMMITTED = { [INTENT]: PROMISES, [TERMS]: EXPLAINED, [TESTS]: TESTED };

let project: Project;

const commit = (): void => project.commit();

beforeEach(() => {
  project = projectFrom("clean");
  for (const [file, text] of Object.entries(COMMITTED)) project.write(file, text);
  commit();
});

afterEach(() => project.discard());

const compare = (since = "HEAD"): Answer => project.ask("compare", `--since=${since}`);

const isError = (...texts: readonly string[]): void => {
  const { exit, said } = compare();
  expect(exit).toBe(1);
  for (const text of texts) expect(said).toContain(text);
};

const changing = (file: keyof typeof COMMITTED, from: string, to: string): void => {
  expect(COMMITTED[file]).toContain(from);
  project.write(file, COMMITTED[file].replace(from, to));
};

describe("comparing the promises with an earlier commit", () => {
  it("[kept-promises/reworded] is an error when a claim says something else, committed or not", () => {
    changing(INTENT, "are added up", "are listed");
    isError("error  [sample/clean]\n       this claim says something else");

    commit();
    expect(compare("HEAD").exit).toBe(0);
    expect(compare("HEAD~1").exit).toBe(1);
  });

  it("[kept-promises/both-shown] prints the old and the new sentence, and who has to see them", () => {
    changing(INTENT, "are added up", "are listed");
    expect(compare().said).toBe(`error  [sample/clean]
       this claim says something else
       was: The prices are added up.
       now: The prices are listed.

Differences from ${project.git("rev-parse", "--short=7", "HEAD")}: 1.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.`);
  });

  it("[kept-promises/both-shown] prints both sentences also when one of them is too long", () => {
    const long = "The prices are added up, one after the other. ".repeat(22).trim();
    const tooLong = `error  ${INTENT}\n       claim "clean": "says" has 1011 characters`;
    changing(INTENT, "The prices are added up.", long);
    isError(tooLong, `       was: The prices are added up.\n       now: ${long}\n`);

    commit();
    isError(tooLong, "No promise differs");
    project.write(INTENT, PROMISES);
    isError(`error  [sample/clean]
       this claim says something else
       was: ${long}
       now: The prices are added up.
`);
  });

  it("[kept-promises/removed] is an error when a claim, its intent or its whole file is gone", () => {
    const gone = "       this claim is gone\n       was: The total is easy to find.\n\n";

    changing(INTENT, PROMISES.slice(PROMISES.indexOf("  - id: judged")), "");
    isError(`error  [sample/judged]\n${gone}`);
    expect(compare().said).not.toContain("[sample/clean]");

    changing(INTENT, "intent: sample", "intent: renamed");
    isError(`error  [sample/judged]\n${gone}`, "error  [sample/clean]");

    project.remove(INTENT);
    isError(`error  [sample/judged]\n${gone}`, "error  [sample/clean]");
  });

  it("[kept-promises/check-changed] is an error when a claim moves between a test and a person", () => {
    changing(INTENT, "check: test", "check: person");
    isError("error  [sample/clean]\n       this claim is checked in another way\n       was: test\n       now: person");

    changing(INTENT, "check: person", "check: test");
    isError("error  [sample/judged]\n       this claim is checked in another way\n       was: person\n       now: test");
  });

  it("[kept-promises/goal-changed] is an error when the goal says something else", () => {
    changing(INTENT, "what the basket costs in €", "a number");
    isError(`error  sample
       the goal says something else
       was: A shopper sees what the basket costs in €.
       now: A shopper sees a number.`);
  });

  it("[kept-promises/covers-less] is an error when an intent leaves out code it covered, or files still to come", () => {
    const less = "error  sample\n       this intent covers less of the code\n";
    project.write("src/tax.ts", "export const tax = 1;\n");
    commit();

    changing(INTENT, '["src/**"]', '["src/price.ts"]');
    isError(`${less}       was: src/**\n       now: src/price.ts\n\n`);

    changing(INTENT, '["src/**"]', '["src/another-*"]');
    isError(`${less}       was: src/**\n       now: src/another-*\n\n`);

    changing(INTENT, '["src/**"]', '["src/*.ts", "test/**"]');
    commit();
    changing(INTENT, '["src/**"]', '["src/price.ts", "src/tax.ts", "test/**"]');
    isError(`${less}       was: src/*.ts, test/**\n       now: src/price.ts, src/tax.ts, test/**\n\n`);
  });

  it("[kept-promises/covers-less] is no error when an intent covers more, or follows its code to another folder", () => {
    changing(INTENT, '["src/**"]', '["src/**", "test/**"]');
    expect(compare().exit).toBe(0);

    changing(INTENT, '["src/**"]', '["**"]');
    expect(compare().exit).toBe(0);

    changing(INTENT, '["src/**"]', '["shop/**"]');
    expect(compare().exit).toBe(1);
    project.write("shop/price.ts", "export const price = 1;\n");
    project.remove("src/price.ts");
    expect(compare().exit).toBe(0);
  });

  it("[kept-promises/word-changed] is an error when a word in a claim or a goal is explained in another way", () => {
    const subject = 'error  the word "price"\n       this word means something else';
    const was = "       was: What one item costs.";

    changing(TERMS, "What one item costs", "The first number");
    isError(`${subject}\n${was}\n       now: The first number.`);

    project.remove(TERMS);
    isError(`${subject}\n${was}\n       now: not explained`);

    project.write(TERMS, `${EXPLAINED}total: Any number.\n`);
    isError('error  the word "total"', "       was: not explained\n       now: Any number.");

    project.write(TERMS, `${EXPLAINED}shopper: Anybody.\n`);
    isError('error  the word "shopper"', "       was: not explained\n       now: Anybody.");

    changing(TERMS, "Money given back", "Something else");
    expect(compare().exit).toBe(0);
  });

  it("[kept-promises/word-changed] names a word for its own explanation, not for a word that uses it", () => {
    project.write(TERMS, `${EXPLAINED}total: What is left after a refund.\n`);
    isError('the word "total"', "Differences from", ": 1.");
    commit();

    project.write(TERMS, `${EXPLAINED}total: Any number.\n`);
    isError("was: What is left after a refund.\n       now: Any number.", ": 1.");

    changing(TERMS, "Money given back", "Something else");
    isError(
      "was: What is left after a refund.\n       now: not explained",
      "was: Money given back.\n       now: Something else.",
      ": 2.",
    );
  });

  it("[kept-promises/fewer-tests] is an error when a claim loses one of its tests, and not when a test moves", () => {
    const lost = "error  [sample/clean]\n       fewer tests name this claim";

    changing(TESTS, "[sample/clean] adds no price", "adds no price");
    isError(`${lost}\n       was: 2\n       now: 1`);

    project.write(INTENT, `${PROMISES}# [sample/clean]\n`);
    isError(`${lost}\n       was: 2\n       now: 1`);

    project.remove(TESTS);
    isError(`${lost}\n       was: 2\n       now: 0`);

    project.write("test/moved.test.ts", TESTED);
    expect(compare().exit).toBe(0);
  });

  it("[kept-promises/added] lists new claims and new intents, and does not call them an error", () => {
    const refunds = 'intent: refunds\ngoal: A shopper gets money back.\ncovers: ["src/**"]\nclaims:\n';
    const paid = "  - id: paid\n    says: The money arrives.\n    check: test\n";
    project.write(INTENT, `${PROMISES}${paid}`);
    project.write(".intents/shop/refunds.yaml", `${refunds}${paid}`);
    commit();

    expect(compare("HEAD~1")).toEqual({
      exit: 0,
      said: `added  refunds
       A shopper gets money back.

added  [sample/paid]
       The money arrives.

added  [refunds/paid]
       The money arrives.

No promise differs from ${project.git("rev-parse", "--short=7", "HEAD~1")}. Nobody has checked whether the tests still ask the same.`,
    });
  });

  it("[kept-promises/no-main] is an error when the earlier promises cannot be read", () => {
    const missing = compare("origin/main");
    expect(missing.exit).toBe(1);
    expect(missing.said).toContain("error  origin/main\n       git finds no commit to compare with");
    expect(missing.said).toContain("fetch this commit and its history first");

    project.write(INTENT, "intent: sample\n");
    commit();
    const broken = `${project.git("rev-parse", "--short=7", "HEAD")}:${INTENT}`;
    project.write(INTENT, PROMISES);
    isError(`error  ${broken}`);
  });

  it("[kept-promises/no-main] is an error when git knows the name twice, because a tag would win over main", () => {
    project.git("update-ref", "refs/remotes/origin/main", "HEAD");
    project.git("config", "core.warnAmbiguousRefs", "false");
    changing(INTENT, "are added up", "are listed");
    commit();
    expect(compare("origin/main").said).toContain("this claim says something else");

    project.git("tag", "origin/main");
    const refused = compare("origin/main");
    expect(refused.exit).toBe(1);
    expect(refused.said).toContain("error  origin/main\n       git knows this name more than once");
    expect(refused.said).toContain("fix: delete the one that does not belong there, or give the full name");
    expect(compare("refs/remotes/origin/main").said).toContain("this claim says something else");
  });

  it("[kept-promises/no-main] is an error when crossed merges leave two versions to compare with", () => {
    const main = project.git("branch", "--show-current");
    project.git("switch", "--quiet", "--create", "other");
    project.git("commit", "--quiet", "--allow-empty", "--message", "other work");
    project.git("switch", "--quiet", main);
    changing(INTENT, "are added up", "are listed");
    commit();
    project.git("switch", "--quiet", "--create", "work", "other");
    project.git("merge", "--quiet", "--no-edit", main);
    project.git("switch", "--quiet", main);
    project.git("merge", "--quiet", "--no-edit", "other");
    project.git("switch", "--quiet", "work");
    project.write(INTENT, PROMISES);
    commit();

    const refused = compare(main);
    expect(refused.exit).toBe(1);
    expect(refused.said).toContain(`error  ${main}\n       your branch and this commit share more than one starting`);
    expect(refused.said).toContain("merge this commit into your branch, then run the command again");

    project.git("merge", "--quiet", "--no-edit", main);
    expect(compare(main).said).toContain("was: The prices are listed.\n       now: The prices are added up.");
  });

  it("is an error when an intent file or the terms cannot be read any more", () => {
    changing(INTENT, "goal:", "aim:");
    isError(`error  ${INTENT}`);

    project.write(INTENT, PROMISES);
    project.write(TERMS, "price:\n");
    isError(`error  ${TERMS}`);
  });

  it("compares with the commit the work started from, so main can move on", () => {
    project.git("branch", "work");
    changing(INTENT, "are added up", "are added up, with tax");
    commit();
    project.git("branch", "moved");
    project.git("switch", "--quiet", "work");

    expect(compare("moved").exit).toBe(0);
  });

  it("reads past a submodule, even one named like a script", () => {
    project.git("update-index", "--add", "--cacheinfo", `160000,${"1".repeat(40)},.a/chart.js`);
    project.git("commit", "--quiet", "--message", "submodule");
    changing(INTENT, "are added up", "are listed");

    isError("error  [sample/clean]\n       this claim says something else", ": 1.");
  });
});

describe("the comparison another program reads", () => {
  const read = (since = "HEAD"): { readonly exit: number; readonly answer: unknown } => {
    const { exit, said } = project.ask("compare", `--since=${since}`, "--json");
    return { exit, answer: JSON.parse(said) };
  };

  const goal = "A shopper sees what the basket costs in €.";
  const clean = { id: "clean", says: "The prices are added up.", check: "test" };
  const judged = { id: "judged", says: "The total is easy to find.", check: "person" };
  const sample = { id: "sample", goal, claims: [clean, judged] };

  it("names each kind of difference and addition, and holds the promises of both commits", () => {
    const paid = { id: "paid", says: "The total is refunded.", check: "test" };
    const listed = { id: "clean", says: "The prices are listed.", check: "person" };
    project.write(
      INTENT,
      `intent: sample
goal: A shopper sees a number.
covers: ["src/another-*", "test/**"]
claims:
  - id: clean
    says: ${listed.says}
    check: person
`,
    );
    project.write(
      ".intents/refunds.yaml",
      `intent: refunds
goal: A shopper gets money back.
covers: ["src/**"]
claims:
  - id: paid
    says: ${paid.says}
    check: test
`,
    );
    project.write(TERMS, "total: Any number.\n");
    changing(TESTS, "[sample/clean] adds no price", "adds no price");
    project.write("vitest.config.ts", "export default {};\n");

    expect(read()).toEqual({
      exit: 1,
      answer: {
        version: 1,
        compared: true,
        commit: project.git("rev-parse", "HEAD"),
        differences: [
          { kind: "goal-changed", intent: "sample", was: goal, now: "A shopper sees a number." },
          { kind: "covers-less", intent: "sample", was: ["src/**"], now: ["src/another-*", "test/**"] },
          { kind: "reworded", intent: "sample", claim: "clean", was: clean.says, now: listed.says },
          { kind: "check-changed", intent: "sample", claim: "clean", was: "test", now: "person" },
          { kind: "fewer-tests", intent: "sample", claim: "clean", was: 2, now: 1 },
          { kind: "removed", intent: "sample", claim: "judged", was: judged.says },
          { kind: "word-changed", word: "price", was: "What one item costs.", now: null },
          { kind: "word-changed", word: "total", was: null, now: "Any number." },
          { kind: "settings-changed", file: "vitest.config.ts" },
        ],
        added: [
          { kind: "new-intent", intent: "refunds", says: "A shopper gets money back." },
          { kind: "new-claim", intent: "refunds", claim: "paid", says: paid.says },
        ],
        before: [sample],
        now: [
          { id: "refunds", goal: "A shopper gets money back.", claims: [paid] },
          { id: "sample", goal: "A shopper sees a number.", claims: [listed] },
        ],
      },
    });
  });

  it("holds the promises also when nothing differs, and says apart when nothing could be compared", () => {
    const head = project.git("rev-parse", "HEAD");
    expect(read()).toEqual({
      exit: 0,
      answer: { version: 1, compared: true, commit: head, differences: [], added: [], before: [sample], now: [sample] },
    });

    const refused = (file: string): object => ({
      exit: 1,
      answer: {
        version: 1,
        compared: false,
        problems: [{ file, says: expect.any(String), fix: expect.any(String) }],
      },
    });
    expect(read("origin/main")).toEqual(refused("origin/main"));
    changing(INTENT, "check: person", "check: nobody");
    expect(read()).toEqual(refused(INTENT));
    changing(INTENT, "is easy to find", "is easy to find ".repeat(70));
    expect(read()).toEqual(refused(INTENT));
  });
});
