import type { Problem, Term } from "../intent/model.ts";
import type { Compared, Difference } from "../status/compare.ts";
import type { Finding, JudgedClaim, JudgedIntent } from "../status/model.ts";
import { termsIn } from "../status/terms.ts";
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

const differenceLines = ({ subject, says, was, now }: Difference): readonly string[] => [
  `error  ${subject}`,
  `       ${says}`,
  ...(was === undefined ? [] : [`       was: ${was}`]),
  ...(now === undefined ? [] : [`       now: ${now}`]),
  "",
];

export const comparedLines = (commit: string, { differences, added }: Compared): readonly string[] => [
  ...differences.flatMap(differenceLines),
  ...added.flatMap(({ subject, says }) => [`added  ${subject}`, `       ${says}`, ""]),
  ...(differences.length === 0
    ? [`No promise differs from ${commit}. Nobody has checked whether the tests still ask the same.`]
    : [
        `Differences from ${commit}: ${differences.length}.`,
        "Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.",
      ]),
];

export const checkedJson = ({ invalid, untrusted, intents }: Examined, blocked: boolean): string =>
  JSON.stringify(
    {
      blocked,
      problems: [...invalid, ...untrusted],
      intents,
      passing: passing(intents),
      claims: claimsOf(intents).length,
      testsComparedWithClaims: false,
    },
    null,
    2,
  );
