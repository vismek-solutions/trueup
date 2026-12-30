import { RELEASE } from "../adapters/release.ts";
import type { Problem, Term } from "../intent/model.ts";
import type { LineChange } from "../status/changes.ts";
import {
  type Addition,
  type Difference,
  type Promises,
  sentencesIn,
  testCountOf,
  wordsIn,
} from "../status/compare.ts";
import type { Finding, JudgedClaim, JudgedIntent } from "../status/model.ts";
import { TECHNICAL, tagOf } from "../status/tags.ts";
import { termsIn } from "../status/terms.ts";
import { type FilesByName, halfRight } from "../status/unknown.ts";
import { type Comparison, shortName } from "./comparison.ts";
import type { Examined } from "./examine.ts";
import { tallyOf, titleLines, unsortedLines } from "./tests.ts";

const STATUS_WIDTH = 12;
const INDENT = " ".repeat(STATUS_WIDTH + 2);

const claimsOf = (intents: readonly JudgedIntent[]): readonly JudgedClaim[] =>
  intents.flatMap(({ claims }) => claims);

const headline = ({ id, goal }: JudgedIntent): readonly string[] => [id, goal, ""];

const claimLine = ({ id, says, status }: JudgedClaim): string => `  ${status.padEnd(STATUS_WIDTH)}${id}: ${says}`;

const findingLines = ({ status, file, title, says, fix }: Finding): readonly string[] => [
  ...(file === undefined ? [] : [`${INDENT}${file}`]),
  ...(title === undefined ? [] : [`${INDENT}  ${title}`]),
  ...(status === "passes" ? [] : [`${INDENT}  ${says}`]),
  ...(fix === undefined ? [] : [`${INDENT}  fix: ${fix}`]),
];

export const problemLines = (problems: readonly Problem[]): readonly string[] =>
  problems.flatMap(({ file, says, fix }) => [`error  ${file}`, `       ${says}`, `       fix: ${fix}`, ""]);

const aboutLines = ({ about }: JudgedIntent): readonly string[] =>
  about === undefined ? [] : [...about.split("\n"), ""];

const wordingOf = ({ goal, about = "", claims }: JudgedIntent): string =>
  [goal, about, ...claims.map(({ says }) => says)].join("\n");

const termLines = (used: readonly Term[]): readonly string[] =>
  used.length === 0 ? [] : ["terms", ...used.map(({ name, means }) => `  ${name}: ${means}`), ""];

const technicalLines = ({ technical }: JudgedIntent, listed: boolean): readonly string[] => {
  if (technical === undefined || (technical.length === 0 && !listed)) return [];
  const titles = listed ? technical.flatMap(titleLines).map((line) => `${INDENT}${line}`) : [];
  return [`  ${TECHNICAL.padEnd(STATUS_WIDTH)}${tallyOf(technical)}`, ...titles];
};

export interface Shown {
  readonly intents: readonly JudgedIntent[];
  readonly terms: readonly Term[];
  readonly listed: boolean;
}

export const shownLines = ({ intents, terms, listed }: Shown): readonly string[] => [
  ...intents.flatMap((intent) => [
    ...headline(intent),
    ...aboutLines(intent),
    ...intent.claims.map(claimLine),
    ...technicalLines(intent, listed),
    "",
  ]),
  ...termLines(termsIn(intents.map(wordingOf).join("\n"), terms)),
];

export const unreadLines = (
  { intents, listed }: Pick<Shown, "intents" | "listed">,
  { file, says, fix }: Problem,
): readonly string[] => {
  const waiting = claimsOf(intents).some(({ status }) => status === "not run");
  if (!waiting && !listed) return [];
  const missing = waiting ? "A claim with a test shows as not run" : "The technical tests are not listed";
  return [
    `${missing}, because no test results were read.`,
    `  ${file}: ${says}`,
    `  To see how its tests went, ${fix}.`,
  ];
};

export const misnamedLines = (intents: readonly JudgedIntent[], unheld: FilesByName): readonly string[] => {
  const found = [...halfRight(intents, unheld)].flatMap(([tag, files]) =>
    [...new Set(files)].map((file) => `  ${file}: ${tag}`),
  );
  return found.length === 0
    ? []
    : ["These files name a claim that no intent holds, so a test title may hold a typing mistake.", ...found, ""];
};

const passing = (intents: readonly JudgedIntent[]): number =>
  claimsOf(intents).filter(({ status }) => status === "passes").length;

export const checkedLines = (
  { invalid, untrusted, intents, tests }: Examined,
  listed: boolean,
): readonly string[] => [
  ...problemLines([...invalid, ...untrusted]),
  ...intents.flatMap((intent) => [
    ...headline(intent),
    ...intent.claims.flatMap((claim) => [claimLine(claim), ...claim.findings.flatMap(findingLines), ""]),
    ...technicalLines(intent, false).flatMap((line) => [line, ""]),
  ]),
  ...(tests === undefined ? [] : unsortedLines(tests, listed)),
  `${passing(intents)} of ${claimsOf(intents).length} claims pass. Nobody has checked whether the tests match the claims.`,
];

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

export const comparedLines = (comparison: Comparison): readonly string[] => {
  if (comparison.kind === "refused") return problemLines(comparison.problems);

  const { compared, unfit, linesIn } = comparison;
  const { differences, added } = compared;
  const commit = shortName(comparison.commit);
  const untested = untestedIn(comparison.now);
  return [
    ...problemLines(unfit),
    ...differences.flatMap((one) => differenceLines(one, linesIn)),
    ...added.flatMap((one) => additionLines(one, untested)),
    ...(differences.length === 0
      ? [`No promise differs from ${commit}. Nobody has checked whether the tests still ask the same.`]
      : [
          `Differences from ${commit}: ${differences.length}.`,
          "Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.",
        ]),
  ];
};

const asJson = (answer: object): string => JSON.stringify(answer, null, 2);

export const checkedJson = (
  { invalid, untrusted, intents, tests }: Pick<Examined, "invalid" | "untrusted" | "intents" | "tests">,
  blocked: boolean,
): string =>
  asJson({
    blocked,
    problems: [...invalid, ...untrusted],
    intents,
    passing: passing(intents),
    claims: claimsOf(intents).length,
    tests,
    testsComparedWithClaims: false,
  });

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

export const comparedJson = (comparison: Comparison): string => {
  const writer = { version: COMPARISON_VERSION, trueupRelease: RELEASE };
  if (comparison.kind === "refused") return asJson({ ...writer, compared: false, problems: comparison.problems });

  const { commit, compared, before, now, unfit } = comparison;
  return asJson({
    ...writer,
    ...(unfit.length === 0 ? { compared: true } : { compared: false, problems: unfit }),
    commit,
    ...compared,
    before: describedIn(before),
    now: describedIn(now),
    meanings: { before: meaningsIn(before), now: meaningsIn(now) },
  });
};
