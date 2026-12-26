import type { ImportQuery, Project, ResolvedImport } from "../project/model.ts";

export interface Scope {
  readonly holds: (path: string) => boolean;
  readonly prefix: string;
}

const stripped = (prefix: string, zone: string | null): string | null =>
  zone?.startsWith(prefix) === true ? zone.slice(prefix.length) : null;

export const scopedTo = (project: Project, { holds, prefix }: Scope): Project => {
  const qualify = (zone: string): string => `${prefix}${zone}`;
  const answered = new Map<string, boolean>();
  const within = (path: string): boolean => {
    const known = answered.get(path);
    if (known !== undefined) return known;

    const found = holds(path);
    answered.set(path, found);
    return found;
  };

  const narrow = (entry: ResolvedImport): ResolvedImport => ({
    ...entry,
    fromZone: stripped(prefix, entry.fromZone),
    viaZone: stripped(prefix, entry.viaZone),
    declaredZone: stripped(prefix, entry.declaredZone),
  });

  const qualified = (query?: ImportQuery): ImportQuery => ({
    ...query,
    ...(query?.fromZone === undefined ? {} : { fromZone: qualify(query.fromZone) }),
    ...(query?.declaredZone === undefined ? {} : { declaredZone: qualify(query.declaredZone) }),
  });

  const scoped = (edges: readonly ResolvedImport[]): readonly ResolvedImport[] =>
    edges.filter((entry) => within(entry.from)).map(narrow);

  return {
    root: project.root,
    relative: project.relative,
    files: project.files.filter(within),
    assets: project.assets.filter(within),
    zoneNames: project.zoneNames
      .filter((zone) => zone.startsWith(prefix))
      .map((zone) => zone.slice(prefix.length)),
    zoneOf: (file) => (within(file) ? stripped(prefix, project.zoneOf(file)) : null),
    roleOf: (zone) => project.roleOf(qualify(zone)),
    filesIn: (zone) => project.filesIn(qualify(zone)),
    imports: (query) => scoped(project.imports(qualified(query))),
    reaches: (query) => scoped(project.reaches(qualified(query))),
    exportsOf: project.exportsOf,
    sourceOf: project.sourceOf,
    mentionsIn: project.mentionsIn,
    declarationsIn: project.declarationsIn,
    commentsIn: project.commentsIn,
    proseIn: project.proseIn,
    referencesIn: project.referencesIn,
    importsWithin: (file, names) =>
      within(file) ? project.importsWithin(file, names).map(narrow) : [],
    reachedWithin: project.reachedWithin,
    vocabularyOf: (zones) => project.vocabularyOf(zones.map(qualify)),
  };
};
