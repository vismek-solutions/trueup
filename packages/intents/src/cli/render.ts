import type { Problem, Term } from "@vismek-solutions/trueup-schema";
import type { Finding, JudgedClaim, JudgedIntent } from "../status/model.ts";
import { TECHNICAL } from "../status/tags.ts";
import { termsIn } from "../status/terms.ts";
import { type FilesByName, halfRight } from "../status/unknown.ts";
import type { Examined } from "./examine.ts";
import { type Sorting, tallyOf, titleLines, testsSeenLines } from "./tests.ts";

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
  problems.flatMap(({ file, line, says, fix }) => [
    `error  ${line === undefined ? file : `${file}:${line}`}`,
    `       ${says}`,
    `       fix: ${fix}`,
    "",
  ]);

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
  sorting: Sorting,
): readonly string[] => [
  ...problemLines([...invalid, ...untrusted]),
  ...intents.flatMap((intent) => [
    ...headline(intent),
    ...intent.claims.flatMap((claim) => [claimLine(claim), ...claim.findings.flatMap(findingLines), ""]),
    ...technicalLines(intent, false).flatMap((line) => [line, ""]),
  ]),
  ...(tests === undefined ? [] : testsSeenLines(tests, sorting)),
  `${passing(intents)} of ${claimsOf(intents).length} claims pass. Nobody has checked whether the tests match the claims.`,
];

export const asJson = (answer: object): string => JSON.stringify(answer, null, 2);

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
