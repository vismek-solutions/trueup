import { dirname } from "node:path";
import type { ZoneRole } from "../zones/model.ts";
import type { Project } from "./model.ts";

export interface NameReaders {
  readonly files: readonly string[];
  readonly directories: readonly string[];
  readonly elsewhere: readonly string[];
  readonly zones: readonly { readonly name: string; readonly role: ZoneRole | null }[];
}

export type NoLanding = "nowhere" | "unsettled";

export interface NameCut {
  readonly travels: readonly string[];
  readonly promote: readonly string[];
  readonly follows: readonly string[];
  readonly opening: readonly string[] | NoLanding;
  readonly importBack: readonly string[];
}

export interface NameReport {
  readonly name: string;
  readonly declared: boolean;
  readonly exported: boolean;
  readonly readers: NameReaders;
  readonly cut: NameCut | null;
}

export const reachedFrom = (
  uses: ReadonlyMap<string, ReadonlySet<string>>,
  roots: Iterable<string>,
): Set<string> => {
  const seen = new Set<string>();
  const pending = [...roots];

  while (pending.length > 0) {
    const next = pending.pop();
    if (next === undefined || seen.has(next)) continue;
    seen.add(next);
    pending.push(...(uses.get(next) ?? []));
  }

  return seen;
};

const spelt = (values: Iterable<string>): readonly string[] => [...new Set(values)].sort();

export interface PlannedMove {
  readonly file: string;
  readonly leaving: readonly string[];
  readonly staying: readonly string[];
  readonly to: string;
}

export type ReportedAfter = (project: Project, move: PlannedMove) => readonly string[];

const readersOf = (project: Project, file: string, name: string): NameReaders => {
  const edges = project.imports().filter((edge) => edge.declaredIn === file && edge.symbol === name);
  const home = project.relative(dirname(file)) || ".";
  const directories = spelt(edges.map((edge) => project.relative(dirname(edge.from)) || "."));

  return {
    files: spelt(edges.map((edge) => project.relative(edge.from))),
    directories,
    elsewhere: directories.filter((directory) => directory !== home),
    zones: spelt(edges.flatMap((edge) => (edge.fromZone === null ? [] : [edge.fromZone]))).map((zone) => ({
      name: zone,
      role: project.roleOf(zone),
    })),
  };
};

export interface AskedName {
  readonly file: string;
  readonly name: string;
  readonly reportedAfter: ReportedAfter;
}

const openingIn = (zones: readonly string[], reportedIn: (zone: string) => readonly string[]): NameCut["opening"] => {
  const [only, ...others] = zones;
  if (only === undefined) return "nowhere";

  return others.length > 0 ? "unsettled" : spelt(reportedIn(only));
};

const cutOf = (project: Project, { file, name, reportedAfter }: AskedName, zones: readonly string[]): NameCut => {
  const uses = project.referencesIn(file);
  const exported = new Set(project.exportsOf(file));
  const needs = reachedFrom(uses, [name]);
  needs.delete(name);
  const keeps = reachedFrom(uses, [...exported].filter((other) => other !== name));

  const travels = [...needs].filter((other) => !keeps.has(other));
  const leaving = new Set([name, ...travels]);
  const read = new Set([...leaving].flatMap((other) => [...(uses.get(other) ?? [])]));
  const staying = project.declarationsIn(file).flatMap((span) => (leaving.has(span.name) ? [] : [span.name]));

  return {
    travels: spelt(travels),
    promote: spelt([...read].filter((other) => !leaving.has(other) && !exported.has(other))),
    follows: spelt(project.importsWithin(file, [...leaving]).map((edge) => edge.specifier)),
    opening: openingIn(zones, (to) => reportedAfter(project, { file, leaving: [...leaving], staying, to })),
    importBack: spelt(
      [...uses].filter(([other, reads]) => !leaving.has(other) && reads.has(name)).map(([other]) => other),
    ),
  };
};

const countedOutside = (readers: NameReaders, home: string | null): readonly string[] =>
  readers.zones.flatMap(({ name, role }) => (role === null && name !== home ? [name] : []));

export const aboutName = (project: Project, asked: AskedName): NameReport => {
  const { file, name } = asked;
  const declared = project.declarationsIn(file).some((declaration) => declaration.name === name);
  const readers = readersOf(project, file, name);

  return {
    name,
    declared,
    exported: project.exportsOf(file).includes(name),
    readers,
    cut: declared ? cutOf(project, asked, countedOutside(readers, project.zoneOf(file))) : null,
  };
};
