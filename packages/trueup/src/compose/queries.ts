import { reachedBy, sharedHomes, type BoundaryRule } from "../claims/boundary.ts";
import {
  siblingsFor,
  type IsolationRule,
  type SiblingPlacement,
  type SiblingsInput,
} from "../claims/isolation/siblings.ts";
import { sizeOf, type ChangeSize, type ReviewBudget } from "../claims/review/budget.ts";
import { ungovernedFlows, type Ungoverned } from "../claims/ungoverned.ts";
import type { FileChange } from "../ports/changes.ts";
import type { Project } from "../project/model.ts";
import { aboutName, type NameReport } from "../project/name.ts";
import { withPlannedFiles } from "../project/planned.ts";
import { distributionsIn, type Distribution } from "../text/calibration.ts";
import type { TextSettings } from "../text/claims.ts";
import { assignZones } from "../zones/assign.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { colocationFor } from "./check.ts";

export const ungovernedIn = (project: Project, boundaries: readonly BoundaryRule[]): Ungoverned =>
  ungovernedFlows(project, boundaries);

export const nameIn = (project: Project, file: string, name: string): NameReport =>
  aboutName(project, file, name);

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
}

export interface ReportedHome {
  readonly zone: string;
  readonly message: string;
}

export interface Homes {
  readonly needs: readonly string[];
  readonly readers: readonly string[];
  readonly open: readonly string[];
  readonly reported: readonly ReportedHome[];
  readonly onlyReader: string | null;
}

const NEW_ZONE = "(a zone no rule names)";

const colocationIn = (candidates: readonly string[], input: HomesInput): ReadonlyMap<string | null, string> => {
  const { project, needs, readers } = input;
  // A zone stands in for the path not chosen yet, and no real file has it because those are absolute.
  const planned = candidates.map((zone) => ({ path: zone, zone, name: "it", needs, readers }));
  const { findings } = colocationFor({ ...input, root: project.root }).check({
    project: withPlannedFiles(project, planned),
  });

  return new Map(findings.map(({ file, message }) => [file, message]));
};

const zonesOf = (files: readonly string[], project: Project): readonly string[] => [
  ...new Set(files.map(project.zoneOf).filter((zone) => zone !== null)),
];

export const homesFor = (input: HomesInput): Homes => {
  const { project, zones, boundaries, colocation = false } = input;
  const asked = { needs: zonesOf(input.needs, project), readers: zonesOf(input.readers, project) };
  const allowed = sharedHomes({ ...asked, names: zones.map((entry) => entry.name), rules: boundaries });
  if (!colocation) return { ...asked, open: allowed, reported: [], onlyReader: null };

  const messages = colocationIn([...allowed, NEW_ZONE], input);
  const counted = asked.readers.find((zone) => project.roleOf(zone) === null) ?? null;

  return {
    ...asked,
    open: allowed.filter((zone) => !messages.has(zone)),
    reported: allowed.flatMap((zone) => {
      const message = messages.get(zone);
      return message === undefined ? [] : [{ zone, message }];
    }),
    onlyReader: messages.has(NEW_ZONE) ? counted : null,
  };
};

export function placementOf({ root, path, zones, boundaries }: PlacementInput): Placement {
  const zone = assignZones({ root, files: [path], zones }).zoneOf(path);
  if (zone === null) return { zone: null, mayReach: [], mayNotReach: [] };

  return { zone, ...reachOf({ zone, zones, boundaries }) };
}
