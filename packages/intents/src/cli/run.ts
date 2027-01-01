import { resolve } from "node:path";
import type { Problem } from "@vismek-solutions/trueup-schema";
import { GitFailed } from "../adapters/repository.ts";
import { BLOCKS } from "../status/model.ts";
import { type Comparison, compareWith } from "./comparison.ts";
import { comparedJson, comparedLines } from "./differences.ts";
import { type Examined, examine } from "./examine.ts";
import { checkedJson, checkedLines, misnamedLines, problemLines, shownLines, unreadLines } from "./render.ts";
import type { Sorting } from "./tests.ts";

export interface IntentsInput {
  readonly cwd: string;
  readonly argv: readonly string[];
  readonly write: (line: string) => void;
}

interface Asked {
  readonly input: IntentsInput;
  readonly results: string | undefined;
  readonly since: string | undefined;
  readonly json: boolean;
  readonly sorting: Sorting;
  readonly technical: boolean;
  readonly names: readonly string[];
}

interface Command {
  readonly takes: readonly string[];
  readonly answer: (asked: Asked) => number;
  readonly refusal: (problems: readonly Problem[], json: boolean) => readonly string[];
}

const EXIT_CLEAN = 0;
const EXIT_ERRORS = 1;
const EXIT_BAD_USAGE = 4;

const RESULTS = "--results=";
const SINCE = "--since=";
const JSON_FLAG = "--json";
const UNSORTED = "--unsorted";
const FAIL_UNSORTED = "--fail-unsorted";
const LIST_TECHNICAL = "--technical";
const OPTIONS = [RESULTS, SINCE, JSON_FLAG, UNSORTED, FAIL_UNSORTED, LIST_TECHNICAL];

const HELP = [
  "trueup intents: what each feature promises, and which promises have a passing test",
  "",
  "usage: trueup intents show [<intent>] [--results=<path> [--technical]]",
  "       trueup intents check --results=<path> [--unsorted] [--fail-unsorted] [--json]",
  "       trueup intents compare --since=<commit> [--json]",
  "",
  "commands",
  "  show     the goal, the claims with their status, and the terms they use",
  "  check    each claim with the tests behind it; exits 1 when a claim blocks",
  "  compare  what is different in the promises since a commit; exits 1 when one changed or lost a test",
  "",
  "options",
  "  --results=<path>  the file the Vitest reporter wrote",
  "  --since=<commit>  the commit or branch to compare with, such as origin/main",
  "  --technical       also the title of each test marked [<intent>/technical]",
  "  --unsorted        also the title of each test that names no claim and no intent",
  "  --fail-unsorted   lists the same tests, and exits 1 when there is one",
  "  --json            the whole answer as JSON",
];

const isBlocked = ({ invalid, untrusted, intents }: Examined): boolean =>
  invalid.length + untrusted.length > 0 || intents.some(({ claims }) => claims.some(({ status }) => BLOCKS[status]));

const misused = ({ write }: IntentsInput, complaint: string): number => {
  for (const line of [complaint, "", ...HELP]) write(line);
  return EXIT_BAD_USAGE;
};

const show = ({ input, results, technical, names }: Asked): number => {
  if (names.length > 1) return misused(input, `show takes one intent, not ${names.join(" ")}`);
  if (technical && results === undefined) return misused(input, "show --technical needs --results=<path>");

  const { invalid, unread, unheld, terms, ...examined } = examine(input.cwd, results);
  const [name] = names;
  const intents = name === undefined ? examined.intents : examined.intents.filter(({ id }) => id === name);
  const shown = { intents, terms, listed: technical };
  const notes = [...misnamedLines(intents, unheld), ...(unread === undefined ? [] : unreadLines(shown, unread))];
  for (const line of [...problemLines(invalid), ...shownLines(shown), ...notes]) input.write(line);
  if (name !== undefined && intents.length === 0) input.write(`no intent is called "${name}"`);

  return invalid.length > 0 || (name !== undefined && intents.length === 0) ? EXIT_ERRORS : EXIT_CLEAN;
};

const isSorted = ({ tests }: Examined): boolean =>
  tests !== undefined && tests.unsorted.length + tests.notLoaded.length === 0;

const check = ({ input, results, json, sorting, names }: Asked): number => {
  if (names.length > 0) return misused(input, `check reads every intent, so it does not take ${names.join(" ")}`);
  if (results === undefined) return misused(input, "check needs --results=<path>");

  const examined = examine(input.cwd, results);
  const blocked = isBlocked(examined) || (sorting.required && !isSorted(examined));
  for (const line of json ? [checkedJson(examined, blocked)] : checkedLines(examined, sorting)) input.write(line);
  return blocked ? EXIT_ERRORS : EXIT_CLEAN;
};

const comparisonLines = (comparison: Comparison, json: boolean): readonly string[] =>
  json ? [comparedJson(comparison)] : comparedLines(comparison);

const isUnchanged = (comparison: Comparison): boolean =>
  comparison.kind === "compared" && comparison.unfit.length + comparison.compared.differences.length === 0;

const compare = ({ input, since, json, names }: Asked): number => {
  if (names.length > 0) return misused(input, `compare reads every intent, so it does not take ${names.join(" ")}`);
  if (since === undefined) return misused(input, "compare needs --since=<commit>");

  const comparison = compareWith(input.cwd, since);
  for (const line of comparisonLines(comparison, json)) input.write(line);
  return isUnchanged(comparison) ? EXIT_CLEAN : EXIT_ERRORS;
};

const unexaminedLines = (invalid: readonly Problem[], json: boolean): readonly string[] =>
  json ? [checkedJson({ invalid, untrusted: [], intents: [], tests: undefined }, true)] : problemLines(invalid);

const answerThroughGit = ({ answer, refusal }: Command, asked: Asked): number => {
  try {
    return answer(asked);
  } catch (error) {
    if (!(error instanceof GitFailed)) throw error;
    const problems = [{ file: ".git", says: error.message, fix: error.fix }];
    for (const line of refusal(problems, asked.json)) asked.input.write(line);
    return EXIT_ERRORS;
  }
};

const COMMANDS: Readonly<Record<string, Command>> = {
  show: { takes: [RESULTS, LIST_TECHNICAL], answer: show, refusal: unexaminedLines },
  check: { takes: [RESULTS, JSON_FLAG, UNSORTED, FAIL_UNSORTED], answer: check, refusal: unexaminedLines },
  compare: {
    takes: [SINCE, JSON_FLAG],
    answer: compare,
    refusal: (problems, json) => comparisonLines({ kind: "refused", problems }, json),
  },
};

const gives = (option: string, entry: string): boolean =>
  option.endsWith("=") ? entry.startsWith(option) : entry === option;

const valueGiven = (option: string, given: readonly string[]): string | undefined =>
  given.find((entry) => gives(option, entry))?.slice(option.length);

export const runIntents = (input: IntentsInput): number => {
  const [name = "--help", ...rest] = input.argv;
  if (name === "--help" || rest.includes("--help")) {
    for (const line of HELP) input.write(line);
    return EXIT_CLEAN;
  }

  const command = COMMANDS[name];
  if (command === undefined) return misused(input, `unrecognised: ${name}`);

  const given = OPTIONS.flatMap((option) => rest.find((entry) => gives(option, entry)) ?? []);
  const names = rest.filter((entry) => !given.includes(entry));
  const unknown = names.find((entry) => entry.startsWith("-"));
  if (unknown !== undefined) return misused(input, `unrecognised: ${unknown}`);
  const refused = given.find((entry) => !command.takes.some((option) => gives(option, entry)));
  if (refused !== undefined) return misused(input, `${name} does not take ${refused.split("=", 1)}`);

  const results = valueGiven(RESULTS, given);
  return answerThroughGit(command, {
    input,
    results: results === undefined ? undefined : resolve(input.cwd, results),
    since: valueGiven(SINCE, given),
    json: given.includes(JSON_FLAG),
    sorting: { listed: given.includes(UNSORTED), required: given.includes(FAIL_UNSORTED) },
    technical: given.includes(LIST_TECHNICAL),
    names,
  });
};
