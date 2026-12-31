import type { SymbolGraph } from "../graph/model.ts";
import type { Project } from "../project/model.ts";
import type { ClaimResult, Coverage, Report } from "../report/model.ts";
import { keepingFindings, newSince } from "../report/since.ts";
import type { ZoneAssignment } from "../zones/model.ts";
import type { CheckContext, Claim, ProjectClaim } from "./model.ts";

interface CoverageInput {
  readonly graph: SymbolGraph;
  readonly zones: ZoneAssignment;
}

const coverageOf = ({ graph, zones }: CoverageInput): Coverage => {
  const counts = { symbol: 0, external: 0, builtin: 0, namespace: 0 };
  for (const edge of graph.edges) {
    if (edge.to.kind in counts) counts[edge.to.kind as keyof typeof counts] += 1;
  }

  return {
    files: graph.files.size,
    edges: graph.edges.length,
    symbolEdges: counts.symbol,
    externalEdges: counts.external,
    builtinEdges: counts.builtin,
    namespaceEdges: counts.namespace,
    unresolvedImports: graph.unresolvedImports.length,
    filesByZone: Object.fromEntries(zones.declaredNames.map((name) => [name, zones.filesIn(name).length])),
    unclassifiedFiles: zones.unclassified.length,
  };
};

export function runClaims(claims: readonly Claim[], context: CheckContext): Report {
  return {
    claims: claims.map((claim) => ({
      claim: claim.name,
      setting: claim.setting,
      onePerFile: claim.onePerFile,
      aboutChange: claim.aboutChange,
      writeFirst: claim.writeFirst,
      ...claim.check(context),
    })),
    coverage: coverageOf(context),
  };
}

export type CausedIn = (after: Project) => readonly ClaimResult[];

export const causedSince = (claims: readonly ProjectClaim[], before: Project): CausedIn => {
  const judged = (project: Project): readonly ClaimResult[] =>
    claims.map((claim) => ({ claim: claim.name, ...claim.check({ project }) }));
  const isNew = newSince(judged(before));

  return (after) => keepingFindings(judged(after), isNew);
};
