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

export interface PlacedBy {
  readonly rules: readonly BoundaryRule[];
  readonly judge: JudgePlanned;
}

export interface ReportedHome extends HomeRefusal {
  readonly zone: string;
}

export interface Neighbours {
  readonly needs: readonly string[];
  readonly readers: readonly string[];
}

export interface PlannedHomes extends Neighbours {
  readonly open: readonly string[];
  readonly reported: readonly ReportedHome[];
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

const answerTo = (question: Question, refusals: Refusals, project: Project): PlannedHomes => {
  const { file, needs, readers, allowed, pathIn } = question;
  const importers = zonesOf(file.readers.filter(({ kind }) => kind === "value"), project);
  const counted = importers.find((zone) => project.roleOf(zone) === null);
  const refusedAnew = refusals.has(pathIn(NEW_ZONE));

  return {
    needs,
    readers,
    open: allowed.filter((zone) => !refusals.has(pathIn(zone))),
    reported: allowed.flatMap((zone) => {
      const refusal = refusals.get(pathIn(zone));
      return refusal === undefined ? [] : [{ zone, ...refusal }];
    }),
    onlyReader: refusedAnew ? (counted ?? null) : null,
    onlyTests: refusedAnew && counted === undefined,
  };
};

export const homeOf = (file: Unplaced, project: Project, { rules, judge }: PlacedBy): PlannedHomes => {
  const question = questionsOn(project, rules)(file, 0);
  return answerTo(question, judge(project, plannedFor(question)), project);
};

export const homesIn = <File extends Unplaced>(
  project: Project,
  files: readonly File[],
  { rules, judge }: PlacedBy,
): readonly HomesOf<File>[] => {
  const questionOn = questionsOn(project, rules);
  const asked = files.map((file, at) => ({ file, question: questionOn(file, at) }));
  const refusals = judge(
    project,
    asked.flatMap(({ question }) => plannedFor(question)),
  );

  return asked.map(({ file, question }) => ({ file, homes: answerTo(question, refusals, project) }));
};
