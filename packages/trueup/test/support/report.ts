import { join } from "node:path";
import { check } from "../../src/main.ts";
import { loadConfig, resolveInclude } from "../../src/config/load.ts";
import type { RunnerOutcome } from "../../src/ports/runner.ts";
import type { ClaimResult, Finding, Report } from "../../src/report/model.ts";

export const reportForConfig = async (configPath: string): Promise<Report> => {
  const { config, root, memberConfigs } = await loadConfig(configPath);
  return await check({
    root,
    roots: resolveInclude(root, config.include),
    ignoreFiles: [configPath, ...memberConfigs],
    ...config,
  });
};

export const readingText = (project: string) => {
  // stryker switches a break on once the file has loaded, so a report made earlier or kept never sees it
  const foundIn = async (claim: string, file: string): Promise<readonly Finding[]> => {
    const report = await reportForConfig(join(project, "trueup.config.ts"));
    return findingsIn(report, claim).filter((finding) => finding.file === join(project, file));
  };

  return {
    foundIn,
    messagesFor: async (claim: string, file: string): Promise<readonly string[]> =>
      (await foundIn(claim, file)).map((finding) => finding.message),
  };
};

export const claimIn = (report: Report, claim: string): ClaimResult | undefined =>
  report.claims.find((entry) => entry.claim === claim);

export const findingsIn = (report: Report, claim: string): readonly Finding[] =>
  claimIn(report, claim)?.findings ?? [];

export const messagesIn = (report: Report, claim: string): string[] =>
  findingsIn(report, claim).map((finding) => finding.message);

export const messagesFor = async (configPath: string, claim: string): Promise<string> =>
  messagesIn(await reportForConfig(configPath), claim).join(" · ");

export const findingsOf = (outcome: RunnerOutcome) => (outcome.kind === "findings" ? outcome.findings : []);

export const reasonOf = (outcome: RunnerOutcome): string => (outcome.kind === "failed" ? outcome.reason : "");
