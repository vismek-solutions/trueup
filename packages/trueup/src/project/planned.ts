import { basename, join } from "node:path";
import { sharedDirectory } from "../paths/shared.ts";
import type { BindingKind } from "../ports/module-record.ts";
import { edgesMatching } from "./build.ts";
import type { Project, ResolvedImport } from "./model.ts";
import type { PlannedMove } from "./name.ts";

export interface PlannedImport {
  readonly file: string;
  readonly kind: BindingKind;
}

export interface PlannedFile {
  readonly path: string;
  readonly zone: string;
  readonly name: string;
  readonly kind: BindingKind;
  readonly needs: readonly PlannedImport[];
  readonly readers: readonly PlannedImport[];
}

interface PlannedEdge {
  readonly from: string;
  readonly to: string;
  readonly kind: BindingKind;
  readonly name: string | null;
}

const NOT_WRITTEN = { literal: false, text: "", start: 0, end: 0 };

export function withPlannedFiles(project: Project, planned: readonly PlannedFile[]): Project {
  const plans = new Map(planned.map((plan) => [plan.path, plan]));
  const zoneOf = (file: string): string | null => plans.get(file)?.zone ?? project.zoneOf(file);

  const resolved = ({ from, to, kind, name }: PlannedEdge): ResolvedImport => ({
    form: "import",
    from,
    fromZone: zoneOf(from),
    specifier: to,
    via: to,
    viaZone: zoneOf(to),
    imported: name ?? "*",
    local: name ?? "",
    kind,
    symbol: name,
    declaredIn: to,
    declaredZone: zoneOf(to),
    at: 0,
    target: name === null ? { kind: "namespace", path: to } : { kind: "symbol", path: to, name },
  });

  const edges = planned.flatMap(({ path, name, needs, readers }) => [
    ...readers.map(({ file, kind }) => resolved({ from: file, to: path, kind, name })),
    // A name here would count the planned file as a reader of what it needs.
    ...needs.map(({ file, kind }) => resolved({ from: path, to: file, kind, name: null })),
  ]);

  return {
    ...project,
    files: [...new Set([...project.files, ...plans.keys()])],
    zoneOf,
    exportsOf: (file) => {
      const plan = plans.get(file);
      const written = project.exportsOf(file);
      return plan === undefined ? written : [...written, plan.name];
    },
    declarationsIn: (file) => {
      const plan = plans.get(file);
      const written = project.declarationsIn(file);
      return plan === undefined ? written : [...written, { name: plan.name, kind: plan.kind, ...NOT_WRITTEN }];
    },
    imports: (query) => [...project.imports(query), ...edgesMatching(edges, query)],
    reaches: (query) => [...project.reaches(query), ...edgesMatching(edges, query)],
  };
}

const landingFor = (project: Project, { file, leaving, to }: PlannedMove): string => {
  const readers = project
    .imports({ fromZone: to })
    .filter(({ declaredIn, symbol }) => declaredIn === file && symbol !== null && leaving.includes(symbol));

  // No file name can hold this character.
  return join(project.root, sharedDirectory(readers.map(({ from }) => project.relative(from))), `\0${basename(file)}`);
};

export function withPlannedMove(project: Project, move: PlannedMove): Project {
  const { file, leaving, staying, to } = move;
  const landed = landingFor(project, move);
  const taken = new Set(project.importsWithin(file, leaving));
  const kept = new Set(project.importsWithin(file, staying));

  const afterwards = (edge: ResolvedImport): readonly ResolvedImport[] => {
    if (!taken.has(edge)) return [edge];
    const moved = { ...edge, from: landed, fromZone: to };
    return kept.has(edge) ? [edge, moved] : [moved];
  };
  const imports = project.imports().flatMap(afterwards);
  const reaches = project.reaches().flatMap(afterwards);

  return {
    ...project,
    zoneOf: (path) => (path === landed ? to : project.zoneOf(path)),
    imports: (query) => edgesMatching(imports, query),
    reaches: (query) => edgesMatching(reaches, query),
  };
}
