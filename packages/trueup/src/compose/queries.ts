import { dirname } from "node:path";
import { reachedBy, type BoundaryRule } from "../claims/boundary.ts";
import {
  siblingsFor,
  type IsolationRule,
  type SiblingPlacement,
  type SiblingsInput,
} from "../claims/isolation/siblings.ts";
import type { DirectoryLimit } from "../claims/placement/directories.ts";
import { homeOf } from "../claims/placement/homes.ts";
import { sizeOf, type ChangeSize, type ReviewBudget } from "../claims/review/budget.ts";
import { ungovernedFlows, type Ungoverned } from "../claims/ungoverned.ts";
import type { FileChange } from "../ports/changes.ts";
import type { Project } from "../project/model.ts";
import { aboutName, type NameReport } from "../project/name.ts";
import type { ClaimResult } from "../report/model.ts";
import { distributionsIn, type Distribution } from "../text/calibration.ts";
import type { TextSettings } from "../text/claims.ts";
import { assignZones } from "../zones/assign.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { directoryClaims, plannedFileClaims, moveJudge, plannedJudge } from "./check.ts";
import { causedByPlacing, folderJudge } from "./homes.ts";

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

export const homesFor = (input: HomesInput) => {
  const { project, boundaries, zones, isolate } = input;
  const rules = { ...input, root: project.root };
  const { reported, stopped, ...answer } = homeOf(plannedValue(input), project, {
    rules: boundaries,
    judge: plannedJudge(rules),
    judgeFolders: folderJudge({ claims: plannedFileClaims(rules), zones, isolate }),
  });

  return {
    ...answer,
    reported: [...reported, ...stopped],
    stoppedBy: [...new Set(stopped.map(({ claim }) => claim))],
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
  const claims = plannedFileClaims({ ...input, root: project.root });
  return causedByPlacing(claims, { ...project, files })({ ...plannedValue(input), path, zone });
};

export interface DirectorySizeInput {
  readonly project: Project;
  readonly path: string;
  readonly isWritten: (path: string) => boolean;
  readonly maxFilesPerDirectory?: number | undefined;
  readonly directoryLimits: readonly DirectoryLimit[];
}

export interface Crowding {
  readonly message: string;
  readonly fitsRename: boolean;
}

export const crowdingAt = (input: DirectorySizeInput): Crowding | null => {
  const { project, path, isWritten, maxFilesPerDirectory, directoryLimits } = input;
  const directory = dirname(path);
  const claims = directoryClaims(maxFilesPerDirectory, directoryLimits);
  const messageFor = (files: readonly string[]): string | undefined =>
    claims
      .flatMap((claim) => claim.check({ project: { ...project, files } }).findings)
      .find((finding) => finding.file === directory)?.message;

  const message = messageFor([...new Set([...project.files, path])]);
  if (message === undefined) return null;

  const written = project.files.filter((file) => dirname(file) === directory && isWritten(file));
  return { message, fitsRename: written.length > 0 && messageFor(written) === undefined };
};

export function placementOf({ root, path, zones, boundaries }: PlacementInput): Placement {
  const zone = assignZones({ root, files: [path], zones }).zoneOf(path);
  if (zone === null) return { zone: null, mayReach: [], mayNotReach: [] };

  return { zone, ...reachOf({ zone, zones, boundaries }) };
}
