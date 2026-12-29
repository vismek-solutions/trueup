import { basename, dirname, join } from "node:path";
import { reachedBy, type BoundaryRule } from "../claims/boundary.ts";
import { standingReader } from "../claims/isolation/groups.ts";
import {
  siblingsFor,
  type IsolationRule,
  type SiblingPlacement,
  type SiblingsInput,
} from "../claims/isolation/siblings.ts";
import type { DirectoryLimit } from "../claims/placement/directories.ts";
import { homeOf, type HomeRefusal } from "../claims/placement/homes.ts";
import { sizeOf, type ChangeSize, type ReviewBudget } from "../claims/review/budget.ts";
import { causedSince } from "../claims/run.ts";
import { ungovernedFlows, type Ungoverned } from "../claims/ungoverned.ts";
import type { FileChange } from "../ports/changes.ts";
import type { Project } from "../project/model.ts";
import { aboutName, type NameReport } from "../project/name.ts";
import { withPlannedFiles } from "../project/planned.ts";
import type { ClaimResult } from "../report/model.ts";
import { distributionsIn, type Distribution } from "../text/calibration.ts";
import type { TextSettings } from "../text/claims.ts";
import { assignZones } from "../zones/assign.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { directoryClaims, plannedFileClaims, moveJudge, plannedJudge } from "./check.ts";

export const ungovernedIn = (project: Project, boundaries: readonly BoundaryRule[]): Ungoverned =>
  ungovernedFlows(project, boundaries);

export interface NameInput extends Rulebook {
  readonly project: Project;
  readonly path: string;
  readonly name: string;
  readonly isolate?: readonly IsolationRule[] | undefined;
  readonly colocation?: boolean | undefined;
}

export const nameIn = ({ project, path, name, ...rules }: NameInput): NameReport =>
  aboutName(project, { file: path, name, reportedAfter: moveJudge({ ...rules, root: project.root }) });

export const siblingsIn = (input: SiblingsInput): readonly SiblingPlacement[] => siblingsFor(input);

export const calibrationIn = (project: Project, text: TextSettings): readonly Distribution[] =>
  distributionsIn(project, text);

export const changeSizeIn = (changed: readonly FileChange[], budget: ReviewBudget): ChangeSize =>
  sizeOf(changed, budget);

export interface Rulebook {
  readonly zones: readonly ZoneDefinition[];
  readonly boundaries: readonly BoundaryRule[];
}

export interface PlacementInput extends Rulebook {
  readonly root: string;
  readonly path: string;
}

export interface Reach {
  readonly mayReach: readonly string[];
  readonly mayNotReach: readonly string[];
}

export interface Placement extends Reach {
  readonly zone: string | null;
}

export interface ReachInput extends Rulebook {
  readonly zone: string;
}

export function reachOf({ zone, zones, boundaries }: ReachInput): Reach {
  const names = zones.map((entry) => entry.name);
  const mayReach = reachedBy(zone, { names, rules: boundaries });

  return { mayReach, mayNotReach: names.filter((name) => !mayReach.includes(name)) };
}

export interface HomesInput extends Rulebook {
  readonly project: Project;
  readonly needs: readonly string[];
  readonly readers: readonly string[];
  readonly isolate?: readonly IsolationRule[] | undefined;
  readonly colocation?: boolean | undefined;
  readonly testInternals?: boolean | undefined;
}

const asValues = (files: readonly string[]) => files.map((file) => ({ file, kind: "value" as const }));

const plannedValue = ({ needs, readers }: Pick<HomesInput, "needs" | "readers">) => ({
  name: "it",
  kind: "value" as const,
  needs: asValues(needs),
  readers: asValues(readers),
});

type CausedAt = (path: string, zone: string) => readonly ClaimResult[];

const causedByPlacing = (input: HomesInput): CausedAt => {
  const { project } = input;
  const causedIn = causedSince(plannedFileClaims({ ...input, root: project.root }), project);
  const value = plannedValue(input);

  return (path, zone) => causedIn(withPlannedFiles(project, [{ ...value, path, zone }]));
};

const besideEach = (files: readonly string[]): readonly string[] => [
  ...new Set(
    files.map((file) => {
      const name = basename(file);
      return join(dirname(file), `new-file${name.slice(name.indexOf("."))}`);
    }),
  ),
];

const spotsIn = ({ project, zones, isolate = [], readers }: HomesInput): ((zone: string) => readonly string[]) => {
  const { root } = project;
  const patterns = isolate.map(({ siblings }) => siblings);
  const standingOf = standingReader(patterns, root);
  const besideReader = new Set(readers.map((file) => dirname(file)));

  return (zone) => {
    const files = [...besideEach(project.filesIn(zone))].sort((a, b) => dirname(a).length - dirname(b).length);
    const told = new Map<string, string>();
    for (const path of assignZones({ root, files, zones }).filesIn(zone)) {
      const standing = `${besideReader.has(dirname(path))}\0${standingOf(path)}`;
      if (!told.has(standing)) told.set(standing, path);
    }
    return [...told.values()];
  };
};

export interface OpenHome {
  readonly zone: string;
  readonly path: string | null;
}

interface JudgedHome extends OpenHome {
  readonly refusal: HomeRefusal | null;
}

interface Tried {
  readonly count: number;
  readonly refusal: HomeRefusal | null;
}

const triedAt = (path: string, caused: readonly ClaimResult[], project: Project): Tried => {
  const found = caused.flatMap(({ claim, findings }) => findings.map((finding) => ({ claim, ...finding })));
  const [first] = found;
  if (first === undefined) return { count: 0, refusal: null };

  const { file, message } = first;
  const about = file === null || file === path ? "" : `${project.relative(file)}  `;
  return { count: found.length, refusal: { claim: first.claim, message: `${about}${message}` } };
};

const judgedHomes = (input: HomesInput): ((zone: string) => JudgedHome) => {
  const { project } = input;
  const causedAt = causedByPlacing(input);
  const spotsOf = spotsIn(input);
  const tryAt = (path: string, zone: string): Tried => triedAt(path, causedAt(path, zone), project);

  return (zone) => {
    const [first, ...others] = spotsOf(zone);
    // No real file has a path that starts with a colon, so an empty zone is judged by its name alone.
    if (first === undefined) return { zone, path: null, refusal: tryAt(`:${zone}`, zone).refusal };

    let nearest = tryAt(first, zone);
    if (nearest.refusal === null) return { zone, path: first, refusal: null };
    for (const path of others) {
      const tried = tryAt(path, zone);
      if (tried.refusal === null) return { zone, path, refusal: null };
      if (tried.count < nearest.count) nearest = tried;
    }
    return { zone, path: null, refusal: nearest.refusal };
  };
};

export const homesFor = (input: HomesInput) => {
  const { project, boundaries } = input;
  const judge = plannedJudge({ ...input, root: project.root });
  const answer = homeOf(plannedValue(input), project, { rules: boundaries, judge });
  const judged = answer.open.map(judgedHomes(input));
  const refused = judged.flatMap(({ zone, refusal }) => (refusal === null ? [] : [{ zone, ...refusal }]));

  return {
    ...answer,
    open: judged.filter(({ refusal }) => refusal === null).map(({ zone, path }): OpenHome => ({ zone, path })),
    reported: [...answer.reported, ...refused],
    stoppedBy: [...new Set(refused.map(({ claim }) => claim))],
  };
};

export type Homes = ReturnType<typeof homesFor>;

export interface PlaceInput extends HomesInput {
  readonly path: string;
  readonly isWritten: boolean;
}

export const findingsAt = (input: PlaceInput): readonly ClaimResult[] => {
  const { project, path, isWritten } = input;
  const zone = project.zoneOf(path);
  if (zone === null) return [];

  const files = isWritten ? project.files : project.files.filter((file) => file !== path);
  return causedByPlacing({ ...input, project: { ...project, files } })(path, zone);
};

export interface DirectorySizeInput {
  readonly project: Project;
  readonly path: string;
  readonly maxFilesPerDirectory?: number | undefined;
  readonly directoryLimits: readonly DirectoryLimit[];
}

export const directoryFindingWith = (input: DirectorySizeInput): string | null => {
  const { project, path, maxFilesPerDirectory, directoryLimits } = input;
  const files = [...new Set([...project.files, path])];
  const findings = directoryClaims(maxFilesPerDirectory, directoryLimits).flatMap(
    (claim) => claim.check({ project: { ...project, files } }).findings,
  );

  return findings.find((finding) => finding.file === dirname(path))?.message ?? null;
};

export function placementOf({ root, path, zones, boundaries }: PlacementInput): Placement {
  const zone = assignZones({ root, files: [path], zones }).zoneOf(path);
  if (zone === null) return { zone: null, mayReach: [], mayNotReach: [] };

  return { zone, ...reachOf({ zone, zones, boundaries }) };
}
