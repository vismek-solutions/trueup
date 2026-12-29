import type { Project } from "../../project/model.ts";
import type { PlannedFile, PlannedImport } from "../../project/planned.ts";
import { sharedHomes, type BoundaryRule } from "../boundary.ts";

export type Unplaced = Omit<PlannedFile, "path" | "zone">;

export interface HomeRefusal {
  readonly claim: string;
  readonly message: string;
}

export type Refusals = ReadonlyMap<string | null, HomeRefusal>;

export type JudgePlanned = (project: Project, planned: readonly PlannedFile[]) => Refusals;

export interface OpenHome {
  readonly zone: string;
  readonly path: string | null;
}

export interface JudgedHome extends OpenHome {
  readonly refusal: HomeRefusal | null;
}

export interface AskedZones {
  readonly file: Unplaced;
  readonly zones: readonly string[];
}

export type JudgeFolders = (project: Project, asked: readonly AskedZones[]) => readonly (readonly JudgedHome[])[];

export interface PlacedBy {
  readonly rules: readonly BoundaryRule[];
  readonly judge: JudgePlanned;
  readonly judgeFolders: JudgeFolders;
}

export interface ReportedHome extends HomeRefusal {
  readonly zone: string;
}

export interface Neighbours {
  readonly needs: readonly string[];
  readonly readers: readonly string[];
}

export interface PlannedHomes extends Neighbours {
  readonly open: readonly OpenHome[];
  readonly reported: readonly ReportedHome[];
  readonly stopped: readonly ReportedHome[];
  readonly onlyReader: string | null;
  readonly onlyTests: boolean;
}

export interface HomesOf<File extends Unplaced> {
  readonly file: File;
  readonly homes: PlannedHomes;
}

interface Question extends Neighbours {
  readonly file: Unplaced;
  readonly allowed: readonly string[];
  readonly pathIn: (zone: string) => string;
}

const NEW_ZONE = "(a zone no rule names)";

const zonesOf = (imports: readonly PlannedImport[], project: Project): readonly string[] => [
  ...new Set(imports.map(({ file }) => project.zoneOf(file)).filter((zone) => zone !== null)),
];

const questionsOn =
  (project: Project, rules: readonly BoundaryRule[]) =>
  (file: Unplaced, at: number): Question => {
    const zones = { needs: zonesOf(file.needs, project), readers: zonesOf(file.readers, project) };

    return {
      ...zones,
      file,
      allowed: sharedHomes({ ...zones, names: project.zoneNames, rules }),
      // No real file has such a path, because those are absolute.
      pathIn: (zone) => `${at}:${zone}`,
    };
  };

const plannedFor = ({ file, allowed, pathIn }: Question): readonly PlannedFile[] =>
  [...allowed, NEW_ZONE].map((zone) => ({ ...file, zone, path: pathIn(zone) }));

const refusedAmong = (judged: readonly JudgedHome[]): readonly ReportedHome[] =>
  judged.flatMap(({ zone, refusal }) => (refusal === null ? [] : [{ zone, ...refusal }]));

const zonesLeft = ({ file, allowed, pathIn }: Question, refusals: Refusals): AskedZones => ({
  file,
  zones: allowed.filter((zone) => !refusals.has(pathIn(zone))),
});

interface Judged {
  readonly project: Project;
  readonly refusals: Refusals;
  readonly left: readonly JudgedHome[];
}

const answerTo = (question: Question, { project, refusals, left }: Judged): PlannedHomes => {
  const { file, needs, readers, allowed, pathIn } = question;
  const importers = zonesOf(file.readers.filter(({ kind }) => kind === "value"), project);
  const counted = importers.find((zone) => project.roleOf(zone) === null);
  const refusedAnew = refusals.has(pathIn(NEW_ZONE));

  return {
    needs,
    readers,
    open: left.filter(({ refusal }) => refusal === null).map(({ zone, path }) => ({ zone, path })),
    reported: refusedAmong(allowed.map((zone) => ({ zone, path: null, refusal: refusals.get(pathIn(zone)) ?? null }))),
    stopped: refusedAmong(left),
    onlyReader: refusedAnew ? (counted ?? null) : null,
    onlyTests: refusedAnew && counted === undefined,
  };
};

export const homeOf = (file: Unplaced, project: Project, { rules, judge, judgeFolders }: PlacedBy): PlannedHomes => {
  const question = questionsOn(project, rules)(file, 0);
  const refusals = judge(project, plannedFor(question));
  const left = judgeFolders(project, [zonesLeft(question, refusals)]).flat();

  return answerTo(question, { project, refusals, left });
};

export const homesIn = <File extends Unplaced>(
  project: Project,
  files: readonly File[],
  { rules, judge, judgeFolders }: PlacedBy,
): readonly HomesOf<File>[] => {
  if (files.length === 0) return [];

  const questionOn = questionsOn(project, rules);
  const asked = files.map((file, at) => ({ file, question: questionOn(file, at) }));
  const refusals = judge(
    project,
    asked.flatMap(({ question }) => plannedFor(question)),
  );
  const judged = judgeFolders(
    project,
    asked.map(({ question }) => zonesLeft(question, refusals)),
  );

  return asked.map(({ file, question }, at) => ({
    file,
    homes: answerTo(question, { project, refusals, left: judged[at] ?? [] }),
  }));
};
