import { existsSync } from "node:fs";
import { dirname, relative } from "node:path";
import { findingsAt, homesFor } from "../../main.ts";
import { resolveInclude } from "../../config/load.ts";
import { DEFAULT_COMMAND } from "../../report/invocation.ts";
import { unanalysed, type Opened } from "../preamble.ts";
import { claimLines } from "./claims.ts";
import { fullDirectoryFor } from "./crowding.ts";
import { homeLines, type Home } from "./homes.ts";

export const NEEDS = "--needs=";

export const READ_BY = "--read-by=";

const LIMIT = "only claims about its imports and its place are asked here; the rest judge the file once it is written";

export type Plan = Pick<Parameters<typeof findingsAt>[0], "needs" | "readers">;

export const saysPlan = (entry: string): boolean => entry.startsWith(NEEDS) || entry.startsWith(READ_BY);

const pathsOf = (argv: readonly string[], flag: string): readonly string[] =>
  (argv.find((entry) => entry.startsWith(flag))?.slice(flag.length) ?? "")
    .split(",")
    .filter((entry) => entry !== "");

export const planIn = (argv: readonly string[], resolved: (entry: string) => string): Plan | null =>
  argv.some(saysPlan)
    ? { needs: pathsOf(argv, NEEDS).map(resolved), readers: pathsOf(argv, READ_BY).map(resolved) }
    : null;

export const unplacedIn = ({ config, root, project }: Opened, { needs, readers }: Plan): string | undefined => {
  const site = { root, config, roots: resolveInclude(root, config.include) };
  return [...needs, ...readers].find((path) => project.zoneOf(path) === null || unanalysed(site, path) !== null);
};

export const homeLinesFor = (opened: Opened, plan: Plan): readonly string[] => {
  const { config, root, project } = opened;
  const { zones, boundaries, isolate, colocation, testInternals, command = DEFAULT_COMMAND } = config;
  const rules = { zones, boundaries };

  const answer = homesFor({ ...rules, ...plan, project, isolate, colocation, testInternals });
  const homes = answer.open.map(({ zone, path }): Home =>
    path === null
      ? { zone, where: null, full: null }
      : { zone, where: relative(root, dirname(path)) || ".", full: fullDirectoryFor(opened, path) },
  );
  return homeLines({ ...answer, rules, homes, command });
};

export const verdictLinesFor = ({ config, project }: Opened, path: string, plan: Plan): readonly string[] => {
  const { zones, boundaries, isolate, colocation, testInternals } = config;
  const rules = { zones, boundaries, isolate, colocation, testInternals };
  const caused = findingsAt({ ...rules, ...plan, project, path, isWritten: existsSync(path) });
  const against = caused.flatMap(({ claim, findings }) =>
    findings.map(({ file, message }) =>
      [claim, ...(file === null ? [] : [project.relative(file)]), message].join("  "),
    ),
  );

  return claimLines(against, [LIMIT]);
};
