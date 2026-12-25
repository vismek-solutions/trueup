import { resolve } from "node:path";
import { GitFailed } from "../adapters/repository.ts";
import { BLOCKS } from "../status/model.ts";
import { compareWith } from "./comparison.ts";
import { type Examined, examine } from "./examine.ts";
import { checkedJson, checkedLines, comparedLines, problemLines, shownLines } from "./render.ts";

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
  readonly names: readonly string[];
}

interface Command {
  readonly takes: readonly string[];
  readonly answer: (asked: Asked) => number;
}

const EXIT_CLEAN = 0;
const EXIT_ERRORS = 1;
const EXIT_BAD_USAGE = 4;

const RESULTS = "--results=";
const SINCE = "--since=";
const JSON_FLAG = "--json";
const OPTIONS = [RESULTS, SINCE, JSON_FLAG];

const HELP = [
  "trueup intents: what each feature promises, and which promises have a passing test",
  "",
  "usage: trueup intents show [<intent>] [--results=<path>]",
  "       trueup intents check --results=<path> [--json]",
  "       trueup intents compare --since=<commit>",
  "",
  "commands",
  "  show     the goal, the claims with their status, and the terms they use",
  "  check    each claim with the tests behind it; exits 1 when a claim blocks",
  "  compare  what is different in the promises since a commit; exits 1 when one changed or lost a test",
  "",
  "options",
  "  --results=<path>  the file the Vitest reporter wrote",
  "  --since=<commit>  the commit or branch to compare with, such as origin/main",
  "  --json            the whole answer as JSON",
];

const isBlocked = ({ invalid, untrusted, intents }: Examined): boolean =>
  invalid.length + untrusted.length > 0 || intents.some(({ claims }) => claims.some(({ status }) => BLOCKS[status]));

const misused = ({ write }: IntentsInput, complaint: string): number => {
  for (const line of [complaint, "", ...HELP]) write(line);
  return EXIT_BAD_USAGE;
};

const show = ({ input, results, names }: Asked): number => {
  if (names.length > 1) return misused(input, `show takes one intent, not ${names.join(" ")}`);

  const { invalid, intents, terms } = examine(input.cwd, results);
  const [name] = names;
  const chosen = name === undefined ? intents : intents.filter(({ id }) => id === name);
  for (const line of [...problemLines(invalid), ...shownLines(chosen, terms)]) input.write(line);
  if (name !== undefined && chosen.length === 0) input.write(`no intent is called "${name}"`);

  return invalid.length > 0 || (name !== undefined && chosen.length === 0) ? EXIT_ERRORS : EXIT_CLEAN;
};

const check = ({ input, results, json, names }: Asked): number => {
  if (names.length > 0) return misused(input, `check reads every intent, so it does not take ${names.join(" ")}`);
  if (results === undefined) return misused(input, "check needs --results=<path>");

  const examined = examine(input.cwd, results);
  const blocked = isBlocked(examined);
  for (const line of json ? [checkedJson(examined, blocked)] : checkedLines(examined)) input.write(line);
  return blocked ? EXIT_ERRORS : EXIT_CLEAN;
};

const compare = ({ input, since, names }: Asked): number => {
  if (names.length > 0) return misused(input, `compare reads every intent, so it does not take ${names.join(" ")}`);
  if (since === undefined) return misused(input, "compare needs --since=<commit>");

  const comparison = compareWith(input.cwd, since);
  if (comparison.kind === "refused") {
    for (const line of problemLines(comparison.problems)) input.write(line);
    return EXIT_ERRORS;
  }

  for (const line of comparedLines(comparison.commit, comparison.compared)) input.write(line);
  return comparison.compared.differences.length > 0 ? EXIT_ERRORS : EXIT_CLEAN;
};

const refuseWithoutGit = ({ input, json }: Asked, { message, fix }: GitFailed): number => {
  const invalid = [{ file: ".git", says: message, fix }];
  const nothing: Examined = { invalid, untrusted: [], intents: [], terms: [] };
  for (const line of json ? [checkedJson(nothing, true)] : problemLines(invalid)) input.write(line);
  return EXIT_ERRORS;
};

const answerThroughGit = ({ answer }: Command, asked: Asked): number => {
  try {
    return answer(asked);
  } catch (error) {
    if (error instanceof GitFailed) return refuseWithoutGit(asked, error);
    throw error;
  }
};

const COMMANDS: Readonly<Record<string, Command>> = {
  show: { takes: [RESULTS], answer: show },
  check: { takes: [RESULTS, JSON_FLAG], answer: check },
  compare: { takes: [SINCE], answer: compare },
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
    names,
  });
};
