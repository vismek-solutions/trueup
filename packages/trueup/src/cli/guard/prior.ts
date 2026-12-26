import type { HookRequest } from "../../ports/proposal.ts";
import type { Finding, Report } from "../../report/model.ts";

export const forgivingReWordings = (report: Report, request: HookRequest): Report => {
  if (request.kind !== "propose") return report;

  const kept = (finding: Finding): Finding =>
    finding.reworded === true ? { ...finding, severity: "warning" } : finding;

  return {
    ...report,
    claims: report.claims.map((claim) => ({ ...claim, findings: claim.findings.map(kept) })),
  };
};
