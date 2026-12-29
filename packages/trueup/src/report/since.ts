import type { ClaimResult, Finding } from "./model.ts";

export type Keep = (finding: Finding, claim: string) => boolean;

export const keepingFindings = (claims: readonly ClaimResult[], keep: Keep): readonly ClaimResult[] =>
  claims
    .map((claim) => ({ ...claim, findings: claim.findings.filter((finding) => keep(finding, claim.claim)) }))
    .filter(({ findings }) => findings.length > 0);

// A message is reworded by every reader that joins, so it cannot tell a new finding from an old one.
const keysOf = (claim: string, { file, symbols = [""] }: Finding): readonly string[] =>
  symbols.map((name) => `${claim}\0${file}\0${name}`);

export const newSince = (before: readonly ClaimResult[]): Keep => {
  const stood = new Set(
    before.flatMap(({ claim, findings }) => findings.flatMap((finding) => keysOf(claim, finding))),
  );
  return (finding, claim) => keysOf(claim, finding).some((key) => !stood.has(key));
};
