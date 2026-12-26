import type { BindingKind } from "../ports/module-record.ts";
import { edgesMatching } from "./build.ts";
import type { Project, ResolvedImport } from "./model.ts";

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

const NOT_WRITTEN = { text: "", start: 0, end: 0 };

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
    zoneOf,
    exportsOf: (file) => {
      const plan = plans.get(file);
      return plan === undefined ? project.exportsOf(file) : [plan.name];
    },
    declarationsIn: (file) => {
      const plan = plans.get(file);
      return plan === undefined ? project.declarationsIn(file) : [{ name: plan.name, kind: plan.kind, ...NOT_WRITTEN }];
    },
    imports: (query) => [...project.imports(query), ...edgesMatching(edges, query)],
    reaches: (query) => [...project.reaches(query), ...edgesMatching(edges, query)],
  };
}
