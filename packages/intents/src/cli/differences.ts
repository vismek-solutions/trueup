import { RELEASE } from "../adapters/release.ts";
import type { LineChange } from "../status/changes.ts";
import {
  type Addition,
  type Difference,
  type Promises,
  sentencesIn,
  testCountOf,
  wordsIn,
} from "../status/compare.ts";
import type { NewTests } from "../status/new-tests.ts";
import { tagOf, technicalTagOf } from "../status/tags.ts";
import { type Comparison, shortName } from "./comparison.ts";
import { asJson, problemLines } from "./render.ts";

const SAYS = {
  reworded: "this claim says something else",
  "check-changed": "this claim is checked in another way",
  removed: "this claim is gone",
  "fewer-tests": "fewer tests name this claim",
  "goal-changed": "the goal says something else",
  "covers-less": "this intent covers less of the code",
  "word-changed": "this word means something else",
  "settings-changed": "this file is not the same, and Vitest can take its settings from it",
} satisfies Record<Difference["kind"], string>;

const subjectOf = (one: Difference | Addition): string => {
  if ("word" in one) return `the word "${one.word}"`;
  if ("file" in one) return one.file;
  return "claim" in one ? tagOf(one.intent, one.claim) : one.intent;
};

const asText = (value: string | number | readonly string[] | null): string =>
  [value ?? "not explained"].flat().join(", ");

const lineChangeLines = ({ gone, added }: LineChange): readonly string[] => {
  const lines = [...gone.map((line) => `       was: ${line}`), ...added.map((line) => `       now: ${line}`)];
  return lines.length > 0
    ? lines
    : ["       no line is new or gone, so only their order, the space around them or the file's permissions changed"];
};

const SAME_TESTS = "       no test file that names this claim changed, so a pass may still prove only the old sentence";

const sideLines = (one: Difference): readonly string[] => [
  `       was: ${asText(one.was)}`,
  ...("now" in one ? [`       now: ${asText(one.now)}`] : []),
  ...(one.kind === "reworded" && one.testsUnchanged ? [SAME_TESTS] : []),
];

const differenceLines = (one: Difference, linesIn: (file: string) => LineChange): readonly string[] => [
  `error  ${subjectOf(one)}`,
  `       ${SAYS[one.kind]}`,
  ...("file" in one ? lineChangeLines(linesIn(one.file)) : sideLines(one)),
  "",
];

const untestedIn = (now: Promises): readonly string[] =>
  now.intents
    .flatMap(({ id, claims }) => claims.filter(({ check }) => check === "test").map((claim) => tagOf(id, claim.id)))
    .filter((tag) => testCountOf(now, tag) === 0);

const hintLines = (one: Addition, untested: readonly string[]): readonly string[] => {
  if (one.kind === "new-intent") {
    return ["       this goal is new, so show it to the person who decides about the feature"];
  }
  return untested.includes(subjectOf(one))
    ? ["       found no test that names this claim, and a name put together from parts is not counted"]
    : [];
};

const additionLines = (one: Addition, untested: readonly string[]): readonly string[] => [
  `added  ${subjectOf(one)}`,
  `       ${one.says}`,
  ...hintLines(one, untested),
  "",
];

const ASKS = {
  "for-claim": "new or changed lines name this claim, so check that these tests prove it",
  technical: "new or changed lines mark a technical test, so check that no user would notice what they test",
} satisfies Record<NewTests["kind"], string>;

const newTestLines = (one: NewTests): readonly string[] => [
  `tests  ${one.kind === "technical" ? technicalTagOf(one.intent) : tagOf(one.intent, one.claim)}`,
  `       ${ASKS[one.kind]}`,
  ...one.places.map(({ file, code }) => `       ${file}: ${code}`),
  "",
];

export const comparedLines = (comparison: Comparison): readonly string[] => {
  if (comparison.kind === "refused") return problemLines(comparison.problems);

  const { compared, newTests, unfit, linesIn } = comparison;
  const { differences, added } = compared;
  const commit = shortName(comparison.commit);
  const untested = untestedIn(comparison.now);
  return [
    ...problemLines(unfit),
    ...differences.flatMap((one) => differenceLines(one, linesIn)),
    ...added.flatMap((one) => additionLines(one, untested)),
    ...newTests.flatMap(newTestLines),
    ...(differences.length === 0
      ? [`No promise differs from ${commit}. Nobody has checked whether the tests still ask the same.`]
      : [
          `Differences from ${commit}: ${differences.length}.`,
          "Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.",
        ]),
  ];
};

const COMPARISON_VERSION = 1;

const describedIn = (side: Promises): readonly object[] =>
  side.intents.map(({ id, goal, claims }) => ({
    id,
    goal,
    goalWords: wordsIn([goal], side.terms),
    claims: claims.map((claim) => ({
      ...claim,
      testCount: testCountOf(side, tagOf(id, claim.id)),
      words: wordsIn([claim.says], side.terms),
    })),
  }));

const meaningsIn = (side: Promises): readonly object[] => {
  const used = new Set(wordsIn(sentencesIn(side), side.terms));
  return side.terms.filter(({ name }) => used.has(name)).map(({ name, means }) => ({ word: name, means }));
};

// a script may send this answer to another machine, so it holds no line of source code
const withoutCode = ({ places, ...one }: NewTests): object => ({
  ...one,
  places: places.map(({ file, line }) => ({ file, line })),
});

export const comparedJson = (comparison: Comparison): string => {
  const writer = { version: COMPARISON_VERSION, trueupRelease: RELEASE };
  if (comparison.kind === "refused") return asJson({ ...writer, compared: false, problems: comparison.problems });

  const { commit, compared, newTests, before, now, unfit } = comparison;
  return asJson({
    ...writer,
    ...(unfit.length === 0 ? { compared: true } : { compared: false, problems: unfit }),
    commit,
    ...compared,
    newTests: newTests.map(withoutCode),
    before: describedIn(before),
    now: describedIn(now),
    meanings: { before: meaningsIn(before), now: meaningsIn(now) },
  });
};
