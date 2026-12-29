import type { Declaration } from "../../ports/module-record.ts";
import type { Project } from "../../project/model.ts";
import type { PlannedImport } from "../../project/planned.ts";
import { SIBLINGS_APART } from "../isolation/groups.ts";
import { type PlacedBy, type PlannedHomes, type ReportedHome, homesIn } from "./homes.ts";

export interface Copy extends Pick<Declaration, "name" | "start" | "end"> {
  readonly file: string;
}

export interface Duplicate extends Pick<Declaration, "name" | "kind"> {
  readonly key: string;
  readonly copies: readonly Copy[];
}

export interface SharedCopy {
  readonly ending: string;
  readonly shutOut: boolean;
  readonly keptApart: boolean;
}

const isUsedBesides = (project: Project, { file, name, start, end }: Copy): boolean =>
  project
    .mentionsIn(file)
    .some((mention) => mention.form === "name" && mention.text === name && (mention.start < start || mention.start >= end));

const readersOf = (project: Project, copy: Copy): readonly PlannedImport[] => {
  const importers = project
    .imports()
    .filter(({ declaredIn, symbol }) => declaredIn === copy.file && symbol === copy.name)
    .map(({ from, kind }) => ({ file: from, kind }));
  if (importers.length > 0 && !isUsedBesides(project, copy)) return importers;

  return [...importers, { file: copy.file, kind: "value" }];
};

const needsOf = (project: Project, { file, name }: Copy): readonly PlannedImport[] =>
  project
    .importsWithin(file, [name, ...project.reachedWithin(file, [name])])
    .flatMap(({ declaredIn, kind }) => (declaredIn === null ? [] : [{ file: declaredIn, kind }]));

const spansZones = (project: Project, { copies }: Duplicate): boolean =>
  new Set(copies.map(({ file }) => project.zoneOf(file)).filter((zone) => zone !== null)).size > 1;

const refusedBy = (reported: readonly ReportedHome[], stopped: readonly ReportedHome[]): string => {
  const zones = new Map<string, readonly string[]>();
  for (const { zone } of reported) zones.set("colocation", [...(zones.get("colocation") ?? []), zone]);
  for (const { zone, claim } of stopped) zones.set(claim, [...(zones.get(claim) ?? []), zone]);

  return [...zones].map(([name, held]) => `${name} would report it in ${[...held].sort().join(" and ")}`).join(" and ");
};

const endingFor = ({ open, reported, stopped, onlyReader, onlyTests }: PlannedHomes): string => {
  if (open.length > 0) {
    const zones = open.map(({ zone }) => zone).sort();
    return `, and a shared copy may live in ${zones.join(" or ")}`;
  }
  if (onlyTests) return ", and a shared copy needs a zone with the tests role, because only tests use it";
  if (onlyReader !== null) {
    const closed = stopped.find(({ zone }) => zone === onlyReader);
    const because =
      closed === undefined ? `the boundaries keep it out of ${onlyReader}` : `${closed.claim} reports it in ${onlyReader}`;
    return `, and no zone may hold a shared copy, because ${because} and colocation reports it anywhere else`;
  }
  if (reported.length + stopped.length === 0) return ", and no zone may hold a copy all of them could reach";

  return `, and a shared copy needs a zone of its own, because ${refusedBy(reported, stopped)}`;
};

export const sharedCopies = (
  project: Project,
  duplicates: readonly Duplicate[],
  placedBy: PlacedBy,
): ReadonlyMap<Duplicate, SharedCopy> => {
  const asked = duplicates
    .filter((duplicate) => spansZones(project, duplicate))
    .map((duplicate) => ({
      duplicate,
      name: duplicate.name,
      kind: duplicate.kind,
      needs: duplicate.copies.flatMap((copy) => needsOf(project, copy)),
      readers: duplicate.copies.flatMap((copy) => readersOf(project, copy)),
    }));

  return new Map(
    homesIn(project, asked, placedBy).map(({ file, homes }) => {
      const isClosed = homes.open.length === 0;
      return [
        file.duplicate,
        {
          ending: endingFor(homes),
          shutOut: isClosed && homes.onlyReader !== null,
          keptApart: isClosed && homes.stopped.some(({ claim }) => claim === SIBLINGS_APART),
        },
      ];
    }),
  );
};
