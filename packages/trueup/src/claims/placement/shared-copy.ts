import type { Declaration } from "../../ports/module-record.ts";
import type { Project } from "../../project/model.ts";
import type { PlannedImport } from "../../project/planned.ts";
import { type PlacedBy, type PlannedHomes, homesIn } from "./homes.ts";

export interface Copy extends Pick<Declaration, "name" | "start" | "end"> {
  readonly file: string;
}

export interface Duplicate extends Pick<Declaration, "name" | "kind"> {
  readonly body: string;
  readonly copies: readonly Copy[];
}

export interface SharedCopy {
  readonly ending: string;
  readonly shutOut: boolean;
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

const endingFor = ({ open, reported, onlyReader, onlyTests }: PlannedHomes): string => {
  if (open.length > 0) return `, and a shared copy may live in ${[...open].sort().join(" or ")}`;
  if (onlyTests) return ", and a shared copy needs a zone with the tests role, because only tests use it";
  if (onlyReader !== null) {
    return `, and no zone may hold a shared copy, because the boundaries keep it out of ${onlyReader} and colocation reports it anywhere else`;
  }
  if (reported.length === 0) return ", and no zone may hold a copy all of them could reach";

  const refused = reported.map(({ zone }) => zone).sort();
  return `, and a shared copy needs a zone of its own, because colocation would report it in ${refused.join(" and ")}`;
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
    homesIn(project, asked, placedBy).map(({ file, homes }) => [
      file.duplicate,
      { ending: endingFor(homes), shutOut: homes.open.length === 0 && homes.onlyReader !== null },
    ]),
  );
};
