import type { Project, ResolvedImport } from "../project/model.ts";
import type { Finding } from "../report/model.ts";
import type { ProjectClaim } from "./model.ts";
import type { ZoneReference } from "./zone-references.ts";

export type EdgeAnchor = "declaring-file" | "imported-module";

export interface BoundaryRule {
  readonly from: string;
  readonly allow: readonly string[];
  readonly anchor?: EdgeAnchor | undefined;
  readonly ignoreTypeOnly?: boolean | undefined;
  readonly governs?: readonly string[] | undefined;
}

export const judges = (rule: BoundaryRule, zone: string): boolean =>
  rule.governs === undefined || rule.governs.includes(zone);

export interface ZoneReach {
  readonly names: readonly string[];
  readonly rules: readonly BoundaryRule[];
}

export const reachedBy = (zone: string, { names, rules }: ZoneReach): readonly string[] => {
  const governing = rules.filter((rule) => rule.from === zone);
  const permits = (rule: BoundaryRule, name: string): boolean =>
    !judges(rule, name) || rule.allow.includes(name);

  return names.filter((name) => name === zone || governing.every((rule) => permits(rule, name)));
};

export interface SharedHomes extends ZoneReach {
  readonly needs: readonly string[];
  readonly readers: readonly string[];
}

export const sharedHomes = ({ needs, readers, ...zones }: SharedHomes): readonly string[] =>
  zones.names
    .filter((name) => needs.every((need) => reachedBy(name, zones).includes(need)))
    .filter((name) => readers.every((reader) => reachedBy(reader, zones).includes(name)));

export interface Refusal {
  readonly from: string;
  readonly to: string;
}

export type RefusalNotes = (refused: readonly Refusal[]) => readonly string[];

interface Breach extends Refusal {
  readonly finding: Finding;
}

const breachOf = (edge: ResolvedImport, rule: BoundaryRule, project: Project): Breach | null => {
  if (rule.ignoreTypeOnly === true && edge.kind === "type") return null;

  const { from, fromZone, via } = edge;
  const viaImported = rule.anchor === "imported-module";
  const anchored = viaImported ? via : edge.declaredIn;
  const targetZone = viaImported ? edge.viaZone : edge.declaredZone;
  if (fromZone === null || anchored === null || targetZone === null) return null;
  if (targetZone === fromZone || rule.allow.includes(targetZone) || !judges(rule, targetZone)) return null;

  const reached =
    via === anchored ? project.relative(anchored) : `${project.relative(anchored)} through ${project.relative(via)}`;

  return {
    from: fromZone,
    to: targetZone,
    finding: {
      severity: "error",
      message: `is ${fromZone} and may not reach ${targetZone}: ${edge.imported} from ${reached}`,
      file: from,
      start: edge.at,
      symbols: [edge.imported],
    },
  };
};

const rulesByOrigin = (rules: readonly BoundaryRule[]): ReadonlyMap<string, BoundaryRule[]> => {
  const byOrigin = new Map<string, BoundaryRule[]>();

  for (const rule of rules) {
    const existing = byOrigin.get(rule.from);
    if (existing === undefined) byOrigin.set(rule.from, [rule]);
    else existing.push(rule);
  }

  return byOrigin;
};

const CAUSE =
  "Code in one zone reached a symbol declared in a zone it may not reach.";

const REMEDY = [
  "Do this:",
  "- Move the code to a zone that may reach the target.",
  "- Or move what the caller needs to a zone the caller may reach.",
  "- Run `{trueup} explain <file>` to see what a file may reach.",
  "",
  "Not the fix: widening the rule so the edge becomes legal.",
];

const guidanceFor = (notes: readonly string[]): string =>
  [CAUSE, ...notes.flatMap((note) => ["", note]), "", ...REMEDY].join("\n");

export function boundaryClaim(rules: readonly BoundaryRule[], notes?: RefusalNotes): ProjectClaim {
  return {
    name: "every-import-respects-its-zone-boundary",
    check: ({ project }) => {
      const byOrigin = rulesByOrigin(rules);

      const breaches = project.reaches().flatMap((edge) => {
        const governing = edge.fromZone === null ? [] : (byOrigin.get(edge.fromZone) ?? []);
        const breach = governing
          .map((rule) => breachOf(edge, rule, project))
          .find((found): found is Breach => found !== null);

        return breach === undefined ? [] : [breach];
      });

      return {
        findings: breaches.map((breach) => breach.finding),
        guidance: guidanceFor(notes === undefined ? [] : notes(breaches)),
      };
    },
  };
}

export const boundaryZoneReferences = (rules: readonly BoundaryRule[]): readonly ZoneReference[] =>
  rules.flatMap((rule) =>
    [rule.from, ...rule.allow].map((zone) => ({ rule: `boundary rule from ${rule.from}`, zone })),
  );
