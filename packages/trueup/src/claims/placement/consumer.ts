import type { Project } from "../../project/model.ts";
import type { KeptApartBy } from "../isolation/siblings.ts";
import type { SymbolReach, UnitOf } from "./reach.ts";
import type { RefusedIn } from "./walls.ts";

export interface Reported {
  readonly reach: SymbolReach;
  readonly owner: string;
  readonly unit: string;
  readonly partwise: boolean;
  readonly atHome: boolean;
  readonly silenced: readonly string[];
}

export interface Reading {
  readonly project: Project;
  readonly unitOf: UnitOf;
  readonly keptApartBy: KeptApartBy;
  readonly refusedIn: RefusedIn;
}

const sharedDirectory = (files: readonly string[], project: Project): string => {
  const segments = files.map((file) => project.relative(file).split("/").slice(0, -1));
  const common: string[] = [];

  for (const [index, name] of (segments[0] ?? []).entries()) {
    if (!segments.every((parts) => parts[index] === name)) break;
    common.push(name);
  }

  return common.join("/");
};

const readersOf = (group: readonly Reported[], { unitOf }: Reading): readonly string[] => {
  const files = group.flatMap(({ reach, unit }) =>
    [...reach.files].filter((file) => unitOf(reach.declaredIn, file) === unit),
  );
  return [...new Set(files)];
};

export const consumerOf = (group: readonly Reported[], entry: Reported, reading: Reading): string => {
  const { project, keptApartBy } = reading;
  const files = readersOf(group, reading);
  const only = files[0];
  if (files.length === 1 && only !== undefined) return project.relative(only);

  const siblings = keptApartBy(files);
  const apart = siblings === null ? "" : `, which \`${siblings}\` keeps apart`;
  return `${entry.partwise ? sharedDirectory(files, project) : entry.owner} (${files.length} files)${apart}`;
};

export const isKeptApart = (group: readonly Reported[], reading: Reading): boolean =>
  reading.keptApartBy(readersOf(group, reading)) !== null;

export const listed = (entry: Reported, { project, unitOf }: Reading): readonly string[] => {
  const mine: string[] = [];
  const others: string[] = [];

  for (const [name, files] of entry.reach.through) {
    for (const file of files) {
      if (unitOf(entry.reach.declaredIn, file) !== entry.unit) continue;
      (name === entry.reach.symbol ? mine : others).push(`- ${name} in ${project.relative(file)}`);
    }
  }

  return others.length === 0 ? [] : [...mine.sort(), ...others.sort()];
};
