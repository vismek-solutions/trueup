import { edgesMatching } from "./build.ts";
import type { Project, ResolvedImport } from "./model.ts";

export interface PlannedFile {
  readonly path: string;
  readonly zone: string;
  readonly name: string;
  readonly needs: readonly string[];
  readonly readers: readonly string[];
}

export function withPlannedFiles(project: Project, planned: readonly PlannedFile[]): Project {
  const plans = new Map(planned.map((plan) => [plan.path, plan]));
  const zoneOf = (file: string): string | null => plans.get(file)?.zone ?? project.zoneOf(file);

  const edgeTo = (from: string, to: string, name: string | null): ResolvedImport => ({
    form: "import",
    from,
    fromZone: zoneOf(from),
    specifier: to,
    via: to,
    viaZone: zoneOf(to),
    imported: name ?? "*",
    local: name ?? "",
    kind: "value",
    symbol: name,
    declaredIn: to,
    declaredZone: zoneOf(to),
    at: 0,
    target: name === null ? { kind: "namespace", path: to } : { kind: "symbol", path: to, name },
  });

  const edges = planned.flatMap(({ path, name, needs, readers }) => [
    ...readers.map((reader) => edgeTo(reader, path, name)),
    // A name here would count the planned file as a reader of what it needs.
    ...needs.map((need) => edgeTo(path, need, null)),
  ]);

  return {
    ...project,
    zoneOf,
    exportsOf: (file) => {
      const plan = plans.get(file);
      return plan === undefined ? project.exportsOf(file) : [plan.name];
    },
    imports: (query) => [...project.imports(query), ...edgesMatching(edges, query)],
    reaches: (query) => [...project.reaches(query), ...edgesMatching(edges, query)],
  };
}
