import { dirname, relative } from "node:path";
import { findingsAt, homesFor, placementOf } from "../../main.ts";
import { resolveInclude } from "../../config/load.ts";
import { unanalysed, type Opened } from "../preamble.ts";
import { claimLines } from "./claims.ts";
import { fullDirectoryFor } from "./crowding.ts";
import { homeLines, probeFor, type Home } from "./homes.ts";

export const NEEDS = "--needs=";

export const READ_BY = "--read-by=";

const LIMIT = "only claims about its imports are asked here; the rest judge the file once it is written";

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
  const { zones, boundaries, isolate, colocation } = config;
  const rules = { zones, boundaries };
  const homeIn = (zone: string): Home => {
    const probe = probeFor(project.filesIn(zone));
    if (probe === null || placementOf({ ...rules, root, path: probe }).zone !== zone) {
      return { zone, where: null, full: null };
    }
    return { zone, where: relative(root, dirname(probe)) || ".", full: fullDirectoryFor(opened, probe) };
  };

  const answer = homesFor({ ...rules, ...plan, project, isolate, colocation });
  return homeLines({ ...answer, rules, homes: answer.open.map(homeIn) });
};

export const verdictLinesFor = ({ config, project }: Opened, path: string, plan: Plan): readonly string[] => {
  const { zones, boundaries, isolate, colocation, testInternals } = config;
  const caused = findingsAt({ ...plan, project, path, zones, boundaries, isolate, colocation, testInternals });
  const against = caused.flatMap(({ claim, findings }) =>
    findings.map(({ file, message }) =>
      [claim, ...(file === null ? [] : [project.relative(file)]), message].join("  "),
    ),
  );

  return claimLines(against, [LIMIT]);
};
