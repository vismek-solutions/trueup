import { basename, dirname, join } from "node:path";
import picomatch from "picomatch";
import { standingReader } from "../claims/isolation/groups.ts";
import type { IsolationRule } from "../claims/isolation/siblings.ts";
import type { ProjectClaim } from "../claims/model.ts";
import type { HomeRefusal, JudgedHome, JudgeFolders, Refusals, Unplaced } from "../claims/placement/homes.ts";
import { causedSince } from "../claims/run.ts";
import type { Project } from "../project/model.ts";
import { withPlannedFiles, type PlannedFile, type PlannedImport } from "../project/planned.ts";
import type { ClaimResult } from "../report/model.ts";
import { assignZones } from "../zones/assign.ts";
import type { ZoneDefinition } from "../zones/model.ts";

export type CausedBy = (planned: PlannedFile) => readonly ClaimResult[];

export const causedByPlacing = (claims: readonly ProjectClaim[], project: Project): CausedBy => {
  const causedIn = causedSince(claims, project);
  return (planned) => causedIn(withPlannedFiles(project, [planned]));
};

// No real file has a path that starts with a colon, so a zone can be judged by its name alone.
const nameAlone = (zone: string): string => `:${zone}`;

export interface FolderRules {
  readonly claims: readonly ProjectClaim[];
  readonly zones: readonly ZoneDefinition[];
  readonly isolate?: readonly IsolationRule[] | undefined;
}

const besideEach = (files: readonly string[]): readonly string[] => [
  ...new Set(
    files.map((file) => {
      const name = basename(file);
      return join(dirname(file), `new-file${name.slice(name.indexOf("."))}`);
    }),
  ),
];

const underGlobs = (root: string, { patterns }: ZoneDefinition): readonly string[] =>
  patterns
    .map((pattern) => picomatch.scan(pattern))
    .filter(({ isGlob }) => isGlob)
    .map(({ base }) => join(root, base, "new-file.ts"));

type PathsIn = (zone: string) => readonly string[];

const newPathsIn = (project: Project, zones: readonly ZoneDefinition[]): PathsIn => {
  const { root } = project;
  const known = new Map<string, readonly string[]>();

  const candidatesIn = (zone: string): readonly string[] => {
    const held = project.filesIn(zone);
    if (held.length > 0) return besideEach(held);
    return zones.filter(({ name }) => name === zone).flatMap((defined) => underGlobs(root, defined));
  };

  return (zone) => {
    const told = known.get(zone);
    if (told !== undefined) return told;

    const files = [...candidatesIn(zone)].sort((a, b) => dirname(a).length - dirname(b).length);
    const paths = assignZones({ root, files, zones }).filesIn(zone);
    known.set(zone, paths);
    return paths;
  };
};

const spotsFor = (project: Project, { zones, isolate = [] }: Omit<FolderRules, "claims">): ((file: Unplaced) => PathsIn) => {
  const pathsIn = newPathsIn(project, zones);
  const standingOf = standingReader(
    isolate.map(({ siblings }) => siblings),
    project.root,
  );

  return ({ readers }) => {
    const besideReader = new Set(readers.map(({ file }) => dirname(file)));

    return (zone) => {
      const spots = new Map<string, string>();
      for (const path of pathsIn(zone)) {
        const standing = `${besideReader.has(dirname(path))}\0${standingOf(path)}`;
        if (!spots.has(standing)) spots.set(standing, path);
      }
      return [...spots.values()];
    };
  };
};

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

const firstFree = (zone: string, spots: readonly string[], tryAt: (path: string) => Tried): JudgedHome => {
  const [first, ...others] = spots;
  if (first === undefined) return { zone, path: null, refusal: tryAt(nameAlone(zone)).refusal };

  let nearest = tryAt(first);
  if (nearest.refusal === null) return { zone, path: first, refusal: null };
  for (const path of others) {
    const tried = tryAt(path);
    if (tried.refusal === null) return { zone, path, refusal: null };
    if (tried.count < nearest.count) nearest = tried;
  }
  return { zone, path: null, refusal: nearest.refusal };
};

export const folderJudge =
  (rules: FolderRules): JudgeFolders =>
  (project, asked) => {
    const causedBy = causedByPlacing(rules.claims, project);
    const spotsOf = spotsFor(project, rules);

    return asked.map(({ file, zones }) =>
      zones.map((zone) =>
        firstFree(zone, spotsOf(file)(zone), (path) => triedAt(path, causedBy({ ...file, path, zone }), project)),
      ),
    );
  };

type RefusedIn = (file: Unplaced, zone: string) => HomeRefusal | null;

const byZonesAlone = (claims: readonly ProjectClaim[], project: Project): RefusedIn => {
  const causedBy = causedByPlacing(claims, project);
  const zonesOf = (imports: readonly PlannedImport[]) => [...new Set(imports.map(({ file }) => project.zoneOf(file)))].sort();
  const known = new Map<string, HomeRefusal | null>();

  return (file, zone) => {
    const key = JSON.stringify([zone, zonesOf(file.needs), zonesOf(file.readers)]);
    const told = known.get(key);
    if (told !== undefined) return told;

    const path = nameAlone(zone);
    const { refusal } = triedAt(path, causedBy({ ...file, path, zone }), project);
    known.set(key, refusal);
    return refusal;
  };
};

const refusalsBy = (claims: readonly ProjectClaim[], project: Project): Refusals =>
  new Map(
    claims.flatMap((claim) =>
      claim
        .check({ project })
        .findings.flatMap(({ file, message, symbols = [] }) =>
          [file, ...symbols].map((about) => [about, { claim: claim.name, message }] as const),
        ),
    ),
  );

export interface ManyFoldersRules extends Omit<FolderRules, "claims"> {
  readonly onZones: readonly ProjectClaim[];
  readonly onFolders: readonly ProjectClaim[];
}

export const manyFoldersJudge =
  ({ onZones, onFolders, ...rules }: ManyFoldersRules): JudgeFolders =>
  (project, asked) => {
    const refusedIn = byZonesAlone(onZones, project);
    const spotsOf = spotsFor(project, rules);
    const planned: PlannedFile[] = [];

    const plannedIn = (file: Unplaced, zone: string): readonly string[] =>
      spotsOf(file)(zone).map((path) => {
        // A finding tells the planned files apart by this text, so it is both the path and the name.
        const own = join(dirname(path), `\0${planned.length}`);
        planned.push({ ...file, zone, path: own, name: own });
        return own;
      });

    const trials = asked.map(({ file, zones }) =>
      zones.map((zone) => {
        const refusal = refusedIn(file, zone);
        return { zone, refusal, spots: refusal === null ? plannedIn(file, zone) : [] };
      }),
    );
    const refusals = refusalsBy(onFolders, withPlannedFiles(project, planned));

    return trials.map((zones) =>
      zones.map(({ zone, refusal, spots }): JudgedHome => {
        const refused = spots.flatMap((spot) => refusals.get(spot) ?? []);
        const isFree = refused.length < spots.length;
        return { zone, path: null, refusal: refusal ?? (isFree ? null : (refused[0] ?? null)) };
      }),
    );
  };
