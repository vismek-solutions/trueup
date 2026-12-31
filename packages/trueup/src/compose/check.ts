import { gitChanges } from "../adapters/git/changes.ts";
import { boundaryClaim, boundaryZoneReferences, type RefusalNotes } from "../claims/boundary.ts";
import { completenessClaims } from "../claims/completeness.ts";
import { customClaims } from "../claims/custom.ts";
import { cycleClaim } from "../claims/cycles.ts";
import { askRunners, delegatedClaims, repairInTurn } from "../claims/delegated.ts";
import {
  isolationClaim,
  loosePlacementClaim,
  type IsolationRule,
} from "../claims/isolation/siblings.ts";
import { apiSurfaceClaim, type ApiSurface } from "../claims/members/api-surface.ts";
import { grantClaim, type MemberGrants } from "../claims/members/grants.ts";
import { unreadMemberNotices, type MemberFolder } from "../claims/members/unread.ts";
import type { Claim, ProjectClaim } from "../claims/model.ts";
import { colocationClaim } from "../claims/placement/colocation.ts";
import { directoryClaim, type DirectoryLimit } from "../claims/placement/directories.ts";
import { duplicationClaim } from "../claims/placement/duplication.ts";
import type { JudgePlanned } from "../claims/placement/homes.ts";
import { readershipClaim } from "../claims/placement/readership.ts";
import { testInternalsClaim, testOnlyExportClaim } from "../claims/placement/test-surface.ts";
import { resolutionClaims } from "../claims/resolution.ts";
import { reviewClaim } from "../claims/review/budget.ts";
import { type AgreedPackages, rulePackageClaim } from "../claims/rule-packages.ts";
import { runClaims } from "../claims/run.ts";
import { seamClaim, seamZoneReferences } from "../claims/seam.ts";
import { zoneReferencesExistClaim } from "../claims/zone-references.ts";
import type { ReadConfig, Settings } from "../config/model.ts";
import type { ParseSources } from "../ports/module-record.ts";
import type { Project } from "../project/model.ts";
import type { ReportedAfter } from "../project/name.ts";
import { withPlannedFiles, withPlannedMove } from "../project/planned.ts";
import { withoutDuplicates, type Report } from "../report/model.ts";
import { textClaims } from "../text/claims.ts";
import type { ZoneDefinition, ZoneRole } from "../zones/model.ts";
import { analyseProject, type Overlay } from "./analysis.ts";
import { manyFoldersJudge } from "./homes.ts";
import { runnerOf } from "./runners.ts";

export interface CheckOptions extends Omit<Settings, "runners"> {
  readonly root: string;
  readonly runners?: ReadConfig["runners"];
  readonly rulePackages?: AgreedPackages | undefined;
  readonly roots?: readonly string[] | undefined;
  readonly zones: readonly ZoneDefinition[];
  readonly directoryLimits?: readonly DirectoryLimit[] | undefined;
  readonly apiSurfaces?: readonly ApiSurface[] | undefined;
  readonly grants?: readonly MemberGrants[] | undefined;
  readonly doorNotes?: RefusalNotes | undefined;
  readonly memberFolders?: readonly MemberFolder[] | undefined;
  readonly overlay?: Overlay | undefined;
  readonly ignoreFiles?: readonly string[] | undefined;
  readonly parseSources?: ParseSources | undefined;
}

const namesOf = (zones: readonly ZoneDefinition[], role: ZoneRole): string[] =>
  zones.filter((zone) => zone.role === role).map((zone) => zone.name);

const roleZonesIn = (zones: readonly ZoneDefinition[]): string[] => [
  ...namesOf(zones, "wiring"),
  ...namesOf(zones, "tests"),
  ...namesOf(zones, "api"),
];

const placementClaims = ({ zones, boundaries = [], isolate = [], root }: CheckOptions): ProjectClaim[] => {
  const testZones = namesOf(zones, "tests");
  const apiZones = namesOf(zones, "api");

  return [
    colocationClaim(roleZonesIn(zones), { zones, boundaries, isolate, root }),
    ...(testZones.length === 0 ? [] : [testOnlyExportClaim({ testZones, apiZones })]),
  ];
};

export const plannedJudge = (options: CheckOptions): JudgePlanned => {
  if (options.colocation !== true) return () => new Map();

  const claims = placementClaims(options);
  return (project, planned) => {
    if (planned.length === 0) return new Map();

    const context = { project: withPlannedFiles(project, planned) };
    return new Map(
      claims.flatMap((claim) =>
        claim.check(context).findings.map(({ file, message }) => [file, { claim: claim.name, message }] as const),
      ),
    );
  };
};

export const moveJudge = (options: CheckOptions): ReportedAfter => {
  if (options.colocation !== true) return () => [];

  const claims = placementClaims(options);
  const reportedIn = (project: Project): ReadonlyMap<string, string> => {
    const findings = claims.flatMap((claim) => claim.check({ project }).findings);
    return new Map(findings.flatMap(({ file, symbols = [] }) => symbols.map((name) => [`${file}\0${name}`, name])));
  };

  return (project, move) => {
    const before = reportedIn(project);
    const after = reportedIn(withPlannedMove(project, move));
    return [...after].flatMap(([key, name]) => (before.has(key) ? [] : [name]));
  };
};

const isolationClaims = (isolate: readonly IsolationRule[]): ProjectClaim[] =>
  isolate.length === 0
    ? []
    : [
        isolationClaim(isolate),
        ...(isolate.some((rule) => rule.wiring !== undefined) ? [loosePlacementClaim(isolate)] : []),
      ];

const under = <T extends object>(setting: string, claims: readonly T[]): T[] =>
  claims.map((claim) => ({ ...claim, setting }));

export const directoryClaims = (max: number | undefined, limits: readonly DirectoryLimit[]): ProjectClaim[] =>
  max === undefined && limits.length === 0 ? [] : [directoryClaim(max ?? Number.POSITIVE_INFINITY, limits)];

const duplicationClaims = (options: CheckOptions): Claim[] => {
  const { duplication: minSize, boundaries = [], zones, isolate = [] } = options;
  if (minSize === undefined) return [];

  const judgeFolders = manyFoldersJudge({
    onZones: [cycleClaim],
    onFolders: isolationClaims(isolate),
    zones,
    isolate,
  });
  return [duplicationClaim({ minSize, rules: boundaries, judge: plannedJudge(options), judgeFolders })];
};

const internalsFor = (zones: readonly ZoneDefinition[]): ProjectClaim =>
  testInternalsClaim({
    testZones: namesOf(zones, "tests"),
    apiZones: namesOf(zones, "api"),
    wiringZones: namesOf(zones, "wiring"),
  });

export const plannedFileClaims = (options: CheckOptions): ProjectClaim[] => {
  const { zones, boundaries = [], isolate = [], colocation, testInternals } = options;

  return [
    boundaryClaim(boundaries),
    cycleClaim,
    ...isolationClaims(isolate),
    ...(colocation === true ? placementClaims(options) : []),
    ...(testInternals === true ? [internalsFor(zones)] : []),
  ];
};

const claimsFor = (options: CheckOptions): Claim[] => {
  const { zones, boundaries = [], seams = [], isolate = [], rules = [] } = options;
  const { maxFilesPerDirectory, directoryLimits = [], apiSurfaces = [], grants = [], doorNotes } = options;
  const { reviewable, colocation, readerships, testInternals, text } = options;
  const { changes = gitChanges(), rulePackages } = options;

  return [
    ...resolutionClaims,
    ...completenessClaims,
    zoneReferencesExistClaim([...boundaryZoneReferences(boundaries), ...seamZoneReferences(seams)]),
    ...under("boundaries", boundaries.length === 0 ? [] : [boundaryClaim(boundaries, doorNotes)]),
    ...under("seams", seams.length === 0 ? [] : [seamClaim(seams)]),
    cycleClaim,
    ...under("isolate", isolationClaims(isolate)),
    ...under("members", apiSurfaces.length === 0 ? [] : [apiSurfaceClaim(apiSurfaces)]),
    ...under("members", grants.length === 0 ? [] : [grantClaim(grants)]),
    ...under("maxFilesPerDirectory", directoryClaims(maxFilesPerDirectory, directoryLimits)),
    ...under("duplication", duplicationClaims(options)),
    ...under("reviewable", reviewable === undefined ? [] : [reviewClaim(reviewable, changes)]),
    ...under("colocation", colocation ? placementClaims(options) : []),
    ...under("readerships", readerships ? [readershipClaim(roleZonesIn(zones))] : []),
    ...under("testInternals", testInternals ? [internalsFor(zones)] : []),
    ...under("text", text === undefined ? [] : textClaims(text)),
    ...under("rulePackages", rulePackages === undefined ? [] : [rulePackageClaim(rulePackages)]),
    ...under("rules", customClaims(rules)),
  ];
};

const examine = async (options: CheckOptions) => {
  const { root, runners = [], memberFolders = [] } = options;
  const asked = askRunners(runners.map(runnerOf), root);
  const { graph, zones, lexicon, project } = analyseProject(options);
  const report = runClaims(claimsFor(options), { root, graph, zones, lexicon, project });

  return { report, notices: unreadMemberNotices(project, memberFolders), answers: await asked };
};

export async function check(options: CheckOptions): Promise<Report> {
  const asFound = await examine(options);
  const repaired = await repairInTurn(asFound.answers, options.root);
  const { report, notices, answers } = repaired ? await examine(options) : asFound;

  return {
    claims: withoutDuplicates([...report.claims, ...under("runners", delegatedClaims(answers))]),
    coverage: report.coverage,
    ...(notices.length === 0 ? {} : { notices }),
  };
}
