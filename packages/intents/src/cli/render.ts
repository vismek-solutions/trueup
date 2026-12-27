import type { Intent, Problem, Term } from "../intent/model.ts";
import type { LineChange } from "../status/changes.ts";
import type { Addition, Difference } from "../status/compare.ts";
import type { Finding, JudgedClaim, JudgedIntent } from "../status/model.ts";
import { tagOf } from "../status/tags.ts";
import { termsIn } from "../status/terms.ts";
import { type Comparison, shortName } from "./comparison.ts";
import type { Examined } from "./examine.ts";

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

export const shownLines = (intents: readonly JudgedIntent[], terms: readonly Term[]): readonly string[] => [
  ...intents.flatMap((intent) => [
    ...headline(intent),
    ...aboutLines(intent),
    ...intent.claims.map(claimLine),
    "",
  ]),
  ...termLines(termsIn(intents.map(wordingOf).join("\n"), terms)),
];

export const unreadLines = (intents: readonly JudgedIntent[], { file, says, fix }: Problem): readonly string[] =>
  claimsOf(intents).some(({ status }) => status === "not run")
    ? [
        "A claim with a test shows as not run, because no test results were read.",
        `  ${file}: ${says}`,
        `  fix: ${fix}`,
      ]
    : [];

const passing = (intents: readonly JudgedIntent[]): number =>
  claimsOf(intents).filter(({ status }) => status === "passes").length;

export const checkedLines = ({ invalid, untrusted, intents }: Examined): readonly string[] => [
  ...problemLines([...invalid, ...untrusted]),
  ...intents.flatMap((intent) => [
    ...headline(intent),
    ...intent.claims.flatMap((claim) => [claimLine(claim), ...claim.findings.flatMap(findingLines), ""]),
  ]),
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
  "settings-changed": "the Vitest settings are not the same",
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

const differenceLines = (one: Difference, linesIn: (file: string) => LineChange): readonly string[] => [
  `error  ${subjectOf(one)}`,
  `       ${SAYS[one.kind]}`,
  ...("was" in one ? [`       was: ${asText(one.was)}`] : []),
  ...("now" in one ? [`       now: ${asText(one.now)}`] : []),
  ...("file" in one ? lineChangeLines(linesIn(one.file)) : []),
  "",
];

export const comparedLines = (comparison: Comparison): readonly string[] => {
  if (comparison.kind === "refused") return problemLines(comparison.problems);

  const { compared, overlong, linesIn } = comparison;
  const { differences, added } = compared;
  const commit = shortName(comparison.commit);
  return [
    ...problemLines(overlong),
    ...differences.flatMap((one) => differenceLines(one, linesIn)),
    ...added.flatMap((one) => [`added  ${subjectOf(one)}`, `       ${one.says}`, ""]),
    ...(differences.length === 0
      ? [`No promise differs from ${commit}. Nobody has checked whether the tests still ask the same.`]
      : [
          `Differences from ${commit}: ${differences.length}.`,
          "Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.",
        ]),
  ];
};

const asJson = (answer: object): string => JSON.stringify(answer, null, 2);

export const checkedJson = ({ invalid, untrusted, intents }: Examined, blocked: boolean): string =>
  asJson({
    blocked,
    problems: [...invalid, ...untrusted],
    intents,
    passing: passing(intents),
    claims: claimsOf(intents).length,
    testsComparedWithClaims: false,
  });

const COMPARISON_VERSION = 1;

const promisesOf = (intents: readonly Intent[]): readonly Pick<Intent, "id" | "goal" | "claims">[] =>
  intents.map(({ id, goal, claims }) => ({ id, goal, claims }));

export const comparedJson = (comparison: Comparison): string => {
  const version = COMPARISON_VERSION;
  const problems = comparison.kind === "refused" ? comparison.problems : comparison.overlong;
  if (comparison.kind === "refused" || problems.length > 0) return asJson({ version, compared: false, problems });

  const { commit, compared, before, now } = comparison;
  return asJson({ version, compared: true, commit, ...compared, before: promisesOf(before), now: promisesOf(now) });
};
