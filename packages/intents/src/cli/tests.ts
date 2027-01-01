import type { TestsOfFile, TestsSeen } from "../status/tests.ts";

const STATES = ["passed", "failed", "skipped", "pending"] as const satisfies readonly TestsOfFile["tests"][number]["state"][];

const countOf = (files: readonly TestsOfFile[]): number => files.flatMap(({ tests }) => tests).length;

export const tallyOf = (files: readonly TestsOfFile[]): string => {
  const states = files.flatMap(({ tests }) => tests.map(({ state }) => state));
  const counts = STATES.map((state) => ({ state, count: states.filter((one) => one === state).length }));
  return [
    `${states.length} ${states.length === 1 ? "test" : "tests"}`,
    ...counts.filter(({ count }) => count > 0).map(({ state, count }) => `${count} ${state}`),
  ].join(", ");
};

export const titleLines = ({ file, tests }: TestsOfFile): readonly string[] => [
  file,
  ...tests.map(({ title, state }) => `  ${title}${state === "passed" ? "" : ` (${state})`}`),
];

export interface Sorting {
  readonly listed: boolean;
  readonly required: boolean;
}

const MADE_AN_ERROR = " --fail-unsorted makes this an error.";
const HOW_TO_SORT = "  fix: put [<intent>/<claim>] in the title, or [<intent>/technical] for a technical test";

const sortingLines = ({ recorded, unsorted }: TestsSeen, { listed, required }: Sorting): readonly string[] => {
  const count = countOf(unsorted);
  if (count === 0) return ["Every recorded test names a claim or its feature."];
  const why = count === 1 ? "is not sorted, because it names" : "are not sorted, because they name";
  const counted = `${count} of ${recorded} tests ${why} no claim and no feature.`;
  if (!listed && !required) return [`${counted} Add --unsorted to list them.`];
  const verdict = required ? [`${counted}${MADE_AN_ERROR}`, HOW_TO_SORT] : [counted];
  return ["Tests that are not sorted:", "", ...unsorted.flatMap((one) => [...titleLines(one), ""]), ...verdict];
};

export const testsSeenLines = (seen: TestsSeen, sorting: Sorting): readonly string[] => [
  ...sortingLines(seen, sorting),
  ...seen.notLoaded.map(
    (file) => `${file} did not load, so its tests are missing here.${sorting.required ? MADE_AN_ERROR : ""}`,
  ),
];
