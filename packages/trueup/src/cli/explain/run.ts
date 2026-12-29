import { existsSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { check, nameIn, reachOf, ungovernedIn } from "../../main.ts";
import { resolveInclude } from "../../config/load.ts";
import { DEFAULT_COMMAND } from "../../report/invocation.ts";

import { EXIT_BAD_USAGE, type CommandInput } from "../command.ts";
import { openedIn, type Opened, type RulebookRequest } from "../preamble.ts";
import { items, tagged } from "../tags.ts";
import { nameLines, type Blocked } from "./name.ts";
import { placementLinesFor, ungovernedLinesFor } from "./path.ts";
import {
  homeLinesFor,
  NEEDS,
  planIn,
  READ_BY,
  saysPlan,
  unplacedIn,
  verdictLinesFor,
  type Plan,
} from "./planned.ts";
import { ungovernedLines } from "./ungoverned.ts";

const UNGOVERNED = "--ungoverned";

const USAGE = [
  `usage: ${DEFAULT_COMMAND} explain <path>[#<name>] [<path>...]`,
  `       ${DEFAULT_COMMAND} explain [<path>...] ${NEEDS}<path>[,<path>] [${READ_BY}<path>[,<path>]]`,
];

const ungovernedFor = async (asked: RulebookRequest): Promise<number> => {
  const opened = await openedIn(asked);
  if (typeof opened === "number") return opened;

  const { config, project } = opened;
  for (const line of ungovernedLines(ungovernedIn(project, config.boundaries))) asked.write(line);
  return 0;
};

const refusedMove = (opened: Opened, path: string, about: ReturnType<typeof nameIn>): Blocked | null => {
  const { config, project } = opened;
  const from = project.zoneOf(path);
  const zones = about.readers.zones.map((zone) => zone.name);
  if (from === null || !zones.includes(from)) return null;

  const { mayReach } = reachOf({ zone: from, zones: config.zones, boundaries: config.boundaries });
  const refused = zones.filter((zone) => zone !== from && !mayReach.includes(zone));

  return refused.length === 0 ? null : { from, zones: refused };
};

interface Target {
  readonly path: string;
  readonly name: string | null;
}

const nameLinesFor = async (opened: Opened, path: string, name: string): Promise<readonly string[]> => {
  const { config, root, project, rulebooks } = opened;
  const report = await check({
    ...config,
    root,
    roots: resolveInclude(root, config.include),
    ignoreFiles: rulebooks,
    runners: [],
  });

  const { zones, boundaries, isolate, colocation } = config;
  const about = nameIn({ project, path, name, zones, boundaries, isolate, colocation });
  const readers = new Set(about.readers.files);
  const against = report.claims.flatMap((claim) =>
    claim.findings.flatMap((finding) => {
      if (finding.symbols?.includes(name) !== true || finding.file === null) return [];
      const at = project.relative(finding.file);
      const mine = finding.file === path || readers.has(at);
      return mine ? [`${claim.claim}  ${at}  ${finding.message}`] : [];
    }),
  );

  return nameLines({
    about,
    against,
    command: config.command ?? DEFAULT_COMMAND,
    blocked: refusedMove(opened, path, about),
  });
};

const refusedIn = (argv: readonly string[], write: (line: string) => void): number | null => {
  const unknown = argv.filter((entry) => entry.startsWith("-") && entry !== UNGOVERNED && !saysPlan(entry));
  if (unknown.length > 0) write(`unrecognised: ${unknown.join(" ")}`);
  else if (argv.some(saysPlan) && argv.some((entry) => !saysPlan(entry) && entry.includes("#"))) {
    write("a name and the flags answer different questions, so give one or the other");
  } else if (argv.length > 0) return null;

  for (const line of USAGE) write(line);
  return EXIT_BAD_USAGE;
};

interface Answer {
  readonly heads: readonly string[];
  readonly body: readonly string[];
  readonly governed: boolean;
}

const targetOf = (entry: string, resolved: (path: string) => string): Target => {
  const [where = "", name] = entry.split("#");
  return { path: resolved(where), name: name ?? null };
};

const answerFor = async (opened: Opened, { path, name }: Target, plan: Plan | null): Promise<Answer> => {
  const head = relative(opened.root, path);
  if (name !== null) return { heads: [`${head}#${name}`], body: await nameLinesFor(opened, path, name), governed: false };

  const ungoverned = ungovernedLinesFor(opened, path);
  if (ungoverned !== null) return { heads: [head], body: ungoverned, governed: false };

  const verdict = plan === null ? [] : verdictLinesFor(opened, path, plan);
  return { heads: [head], body: [...placementLinesFor(opened, path), ...verdict], governed: true };
};

const groupedByBody = (answers: readonly Answer[]): readonly Answer[] => {
  const grouped = new Map<string, Answer>();
  for (const answer of answers) {
    const key = answer.body.join("\n");
    const same = grouped.get(key);
    grouped.set(key, same === undefined ? answer : { ...same, heads: [...same.heads, ...answer.heads] });
  }
  return [...grouped.values()];
};

const targetLinesFor = async (
  opened: Opened,
  targets: readonly Target[],
  plan: Plan | null,
): Promise<readonly string[]> => {
  const answers = await Promise.all(targets.map((target) => answerFor(opened, target, plan)));
  const governed = targets.filter((_, index) => answers[index]?.governed === true).map((target) => target.path);
  const named = opened.config.rules.filter((rule) => governed.some(rule.covers)).map((rule) => rule.name);

  const blocks = [
    ...groupedByBody(answers).map(({ heads, body }) => tagged("answer", [...tagged("paths", items(heads)), ...body])),
    ...(named.length === 0 ? [] : [tagged("custom-rules", items(named))]),
  ];
  return blocks.flatMap((block, index) => (index === 0 ? block : ["", ...block]));
};

const unwritten = (paths: readonly string[]): Map<string, string> =>
  new Map(paths.filter((path) => !existsSync(path)).map((path) => [path, ""]));

export async function runExplain(input: CommandInput): Promise<number> {
  const { cwd, argv, write } = input;
  const refused = refusedIn(argv, write);
  if (refused !== null) return refused;

  if (argv.includes(UNGOVERNED)) return ungovernedFor(input);

  const resolved = (entry: string): string => (isAbsolute(entry) ? entry : resolve(cwd, entry));
  const plan = planIn(argv, resolved);
  const targets = argv.filter((entry) => !saysPlan(entry)).map((entry) => targetOf(entry, resolved));
  const paths = targets.filter(({ name }) => name === null).map(({ path }) => path);

  const opened = await openedIn(input, unwritten([...paths, ...(plan?.needs ?? []), ...(plan?.readers ?? [])]));
  if (typeof opened === "number") return opened;

  const unplaced = plan === null ? undefined : unplacedIn(opened, plan);
  if (unplaced !== undefined) {
    write(`no zone covers ${relative(cwd, unplaced)}`);
    write("Name a file this analysis reads, since the zone it sits in is what places the new one.");
    return EXIT_BAD_USAGE;
  }

  const homeless = plan !== null && targets.length === 0;
  for (const line of homeless ? homeLinesFor(opened, plan) : await targetLinesFor(opened, targets, plan)) write(line);
  return 0;
}
