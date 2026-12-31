import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Project } from "./support/project.ts";
import { changeIn, INTENT, promisedProject, TERMS, TESTS } from "./support/promised.ts";

const SETTINGS = "vitest.config.ts";
const EMPTY_SETTINGS = "export default {};\n";
const EMPTY_SETTINGS_ID = "ff8b4c56321a3362fc00224b01800f62466f9a1f";

const { version: trueupRelease } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const goal = "A shopper sees what the basket costs in €.";
const clean = { id: "clean", says: "The prices are added up.", check: "test", testCount: 2, words: ["price"] };
const judged = { id: "judged", says: "The total is easy to find.", check: "person", testCount: 0, words: [] };
const sample = { id: "sample", goal, goalWords: [], claims: [clean, judged] };
const price = { word: "price", means: "What one item costs." };

let project: Project;

beforeEach(() => {
  project = promisedProject();
});

afterEach(() => project.discard());

const read = (since = "HEAD") => {
  const { exit, said } = project.ask("compare", `--since=${since}`, "--json");
  return { exit, answer: JSON.parse(said) };
};

describe("the comparison another program reads", () => {
  it("names each kind of difference and addition, and holds the promises of both commits and no line of code", () => {
    const paid = { id: "paid", says: "The total is refunded.", check: "test", testCount: 0, words: ["total"] };
    const listed = { id: "clean", says: "The prices are listed.", check: "person", testCount: 1, words: [] };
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
    const renamed = 'it("[sample/clean] lists two prices", () => {});';
    const technical = 'it("[sample/technical] rounds up", () => {});';
    project.write(TESTS, `\n${renamed}\n${technical}\n`);
    project.write(SETTINGS, EMPTY_SETTINGS);
    const was = project.git("rev-parse", `HEAD:${SETTINGS}`);

    expect(read()).toEqual({
      exit: 1,
      answer: {
        version: 1,
        trueupRelease,
        compared: true,
        commit: project.git("rev-parse", "HEAD"),
        differences: [
          { kind: "goal-changed", intent: "sample", was: goal, now: "A shopper sees a number." },
          { kind: "covers-less", intent: "sample", was: ["src/**"], now: ["src/another-*", "test/**"] },
          { kind: "reworded", intent: "sample", claim: "clean", was: clean.says, now: listed.says, testsUnchanged: false },
          { kind: "check-changed", intent: "sample", claim: "clean", was: "test", now: "person" },
          { kind: "fewer-tests", intent: "sample", claim: "clean", was: 2, now: 1 },
          { kind: "removed", intent: "sample", claim: "judged", was: judged.says },
          { kind: "word-changed", word: "price", was: price.means, now: null },
          { kind: "word-changed", word: "total", was: null, now: "Any number." },
          { kind: "settings-changed", file: SETTINGS, was, now: EMPTY_SETTINGS_ID },
        ],
        added: [
          { kind: "new-intent", intent: "refunds", says: "A shopper gets money back." },
          { kind: "new-claim", intent: "refunds", claim: "paid", says: paid.says },
        ],
        newTests: [
          { kind: "for-claim", intent: "sample", claim: "clean", places: [{ file: TESTS, line: 2 }] },
          { kind: "technical", intent: "sample", places: [{ file: TESTS, line: 3 }] },
        ],
        before: [sample],
        now: [
          { id: "refunds", goal: "A shopper gets money back.", goalWords: [], claims: [paid] },
          { id: "sample", goal: "A shopper sees a number.", goalWords: [], claims: [listed] },
        ],
        meanings: { before: [price], now: [{ word: "total", means: "Any number." }] },
      },
    });
  });

  it("holds the promises also when nothing differs, and says apart when nothing could be compared", () => {
    const head = project.git("rev-parse", "HEAD");
    expect(read()).toEqual({
      exit: 0,
      answer: {
        version: 1,
        trueupRelease,
        compared: true,
        commit: head,
        differences: [],
        added: [],
        newTests: [],
        before: [sample],
        now: [sample],
        meanings: { before: [price], now: [price] },
      },
    });

    const refused = (place: { file: string; line?: number }): object => ({
      exit: 1,
      answer: {
        version: 1,
        trueupRelease,
        compared: false,
        problems: [{ ...place, says: expect.any(String), fix: expect.any(String) }],
      },
    });
    expect(read("origin/main")).toEqual(refused({ file: "origin/main" }));
    changeIn(project, INTENT, ["check: person", "check: nobody"]);
    expect(read()).toEqual(refused({ file: INTENT, line: 10 }));
  });

  it("compares also when a sentence is too long, and is no accepted comparison until it is short enough", () => {
    const long = `The total ${"is easy to find ".repeat(70).trim()}.`;
    changeIn(project, INTENT, [judged.says, long]);

    expect(read()).toMatchObject({
      exit: 1,
      answer: {
        compared: false,
        problems: [{ file: INTENT, says: expect.stringContaining("1000 at most") }],
        commit: project.git("rev-parse", "HEAD"),
        differences: [{ kind: "reworded", claim: "judged", was: judged.says, now: long, testsUnchanged: false }],
        before: [sample],
        now: [{ ...sample, claims: [clean, { ...judged, says: long }] }],
      },
    });
  });

  it("names the words of each sentence, also one that only the explanation of another word uses", () => {
    const meanings = [
      { word: "refund", means: "Money given back." },
      { word: "price", means: "What one item costs without a refund." },
      { word: "shopper", means: "Anybody who pays." },
    ];
    project.write(TERMS, ["tax: Never used.", ...meanings.map(({ word, means }) => `${word}: ${means}`)].join("\n"));

    const { answer } = read();
    expect(answer.now).toEqual([
      { ...sample, goalWords: ["shopper"], claims: [{ ...clean, words: ["price", "refund"] }, judged] },
    ]);
    expect(answer.meanings).toEqual({ before: [price], now: meanings });
  });

  it("gives every edit of a settings file its own id, and null to a side without the file", () => {
    const committed = project.git("rev-parse", `HEAD:${SETTINGS}`);
    const isReported = (file: string, was: string | null, now: string | null): void =>
      expect(read().answer.differences).toEqual([{ kind: "settings-changed", file, was, now }]);

    project.write(SETTINGS, EMPTY_SETTINGS);
    isReported(SETTINGS, committed, EMPTY_SETTINGS_ID);
    project.git("config", "core.autocrlf", "true");
    project.write(SETTINGS, EMPTY_SETTINGS.replace("\n", "\r\n"));
    isReported(SETTINGS, committed, EMPTY_SETTINGS_ID);
    project.write(SETTINGS, "export default [];\n");
    isReported(SETTINGS, committed, project.git("hash-object", SETTINGS));

    project.remove(SETTINGS);
    isReported(SETTINGS, committed, null);
    project.commit();
    project.write("vite.config.ts", EMPTY_SETTINGS);
    isReported("vite.config.ts", null, EMPTY_SETTINGS_ID);
  });
});
