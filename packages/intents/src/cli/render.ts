import type { Problem } from "../intent/model.ts";
import type { Finding, JudgedClaim, JudgedIntent } from "../status/model.ts";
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

export const shownLines = (intents: readonly JudgedIntent[]): readonly string[] =>
  intents.flatMap((intent) => [...headline(intent), ...intent.claims.map(claimLine), ""]);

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
