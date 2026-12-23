import { resolve } from "node:path";
import { BLOCKS } from "../status/model.ts";
import { type Examined, examine } from "./examine.ts";
import { checkedJson, checkedLines, problemLines, shownLines } from "./render.ts";

export interface IntentsInput {
  readonly cwd: string;
  readonly argv: readonly string[];
  readonly write: (line: string) => void;
}

interface Asked {
  readonly input: IntentsInput;
  readonly results: string | undefined;
  readonly json: boolean;
  readonly names: readonly string[];
}

const EXIT_CLEAN = 0;
const EXIT_ERRORS = 1;
const EXIT_BAD_USAGE = 4;

const RESULTS = "--results=";
const JSON_FLAG = "--json";

const HELP = [
  "trueup intents: what each feature promises, and which promises have a passing test",
  "",
  "usage: trueup intents show [<intent>] [--results=<path>]",
  "       trueup intents check --results=<path> [--json]",
  "",
  "commands",
  "  show     the goal, the claims with their status, and the terms they use",
  "  check    each claim with the tests behind it; exits 1 when a claim blocks",
  "",
  "options",
  "  --results=<path>  the file the Vitest reporter wrote",
  "  --json            the whole answer as JSON",
];

const isBlocked = ({ invalid, untrusted, intents }: Examined): boolean =>
  invalid.length + untrusted.length > 0 || intents.some(({ claims }) => claims.some(({ status }) => BLOCKS[status]));

const misused = ({ write }: IntentsInput, complaint: string): number => {
  for (const line of [complaint, "", ...HELP]) write(line);
  return EXIT_BAD_USAGE;
};

const show = ({ input, results, json, names }: Asked): number => {
  if (json) return misused(input, "show does not take --json");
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

const COMMANDS: Readonly<Record<string, (asked: Asked) => number>> = { show, check };

export const runIntents = (input: IntentsInput): number => {
  const [name = "--help", ...rest] = input.argv;
  if (name === "--help" || rest.includes("--help")) {
    for (const line of HELP) input.write(line);
    return EXIT_CLEAN;
  }

  const command = COMMANDS[name];
  if (command === undefined) return misused(input, `unrecognised: ${name}`);

  const given = rest.find((entry) => entry.startsWith(RESULTS));
  const names = rest.filter((entry) => entry !== given && entry !== JSON_FLAG);
  const unknown = names.find((entry) => entry.startsWith("-"));
  if (unknown !== undefined) return misused(input, `unrecognised: ${unknown}`);

  const results = given === undefined ? undefined : resolve(input.cwd, given.slice(RESULTS.length));
  return command({ input, results, json: rest.includes(JSON_FLAG), names });
};
