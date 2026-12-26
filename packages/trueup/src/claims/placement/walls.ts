import type { Project, ResolvedImport } from "../../project/model.ts";
import { reachedBy, type BoundaryRule } from "../boundary.ts";
import type { SymbolReach } from "./reach.ts";

export type RefusedIn = (zone: string, imports: readonly ResolvedImport[]) => boolean;

export type WalledFrom = (declaredZone: string, consumer: string) => boolean;

const holdingValues = (boundaries: readonly BoundaryRule[]): readonly BoundaryRule[] =>
  boundaries.filter(({ anchor }) => anchor !== "imported-module");

const mayReach = (from: string, to: string, rules: readonly BoundaryRule[]): boolean =>
  reachedBy(from, { names: [to], rules }).includes(to);

export const refusalReader = (boundaries: readonly BoundaryRule[]): RefusedIn => {
  const forValues = holdingValues(boundaries);
  const forTypes = forValues.filter(({ ignoreTypeOnly }) => ignoreTypeOnly !== true);

  return (zone, imports) =>
    imports.some(({ kind, declaredZone }) => {
      if (declaredZone === null) return false;

      return !mayReach(zone, declaredZone, kind === "type" ? forTypes : forValues);
    });
};

export const wallReader = (boundaries: readonly BoundaryRule[], zones: readonly string[]): WalledFrom => {
  const rules = holdingValues(boundaries);

  return (declaredZone, consumer) =>
    zones.some((zone) => mayReach(zone, consumer, rules) && !mayReach(zone, declaredZone, rules));
};

export const importsOf = (project: Project, file: string): readonly ResolvedImport[] =>
  project.reaches().filter((edge) => edge.from === file);

export const importsMovedWith = (project: Project, { declaredIn, symbol }: SymbolReach): readonly ResolvedImport[] => {
  const exported = new Set(project.exportsOf(declaredIn));
  // An unnamed default export has no declaration of its own to read imports from.
  if (exported.size === 1) return importsOf(project, declaredIn).filter(({ form }) => form === "import");

  const uses = project.referencesIn(declaredIn);
  const moved = new Set([symbol]);

  for (const holder of moved) {
    for (const used of uses.get(holder) ?? []) if (!exported.has(used)) moved.add(used);
  }

  return project.importsWithin(declaredIn, [...moved]);
};
