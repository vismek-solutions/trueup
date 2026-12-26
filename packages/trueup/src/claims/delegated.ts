import type { Runner, RunnerFinding, RunnerOutcome } from "../ports/runner.ts";
import type { ClaimResult, Finding } from "../report/model.ts";

export const RUNNERS_RAN_CLAIM = "every-delegated-tool-ran";

const RAN_GUIDANCE = `A configured analyzer did not run, so its checks did not happen.

Do this:
- Fix the command, or install the tool.
- Or remove the runner from the config, if the project no longer uses it.`;

const findingGuidance = (runner: string, findings: readonly RunnerFinding[]): string => {
  const told = [...findings.map(({ hint }) => hint), ...findings.map(({ explained }) => explained)];
  const steps = [...new Set(told)].filter((step) => step !== undefined);
  const source = `Reported by ${runner}, not by these rules.`;
  if (steps.length === 0) return `${source} Consult ${runner} for what it means.`;

  return [source, "", "Do this:", ...steps.map((step) => `- ${step}`)].join("\n");
};

const claimNameOf = (runner: string, category: string): string => `${runner}/${category}`;

export interface Answer {
  readonly runner: Runner;
  readonly outcome: RunnerOutcome;
}

const ask = async (runner: Runner, root: string): Promise<Answer> => {
  try {
    return { runner, outcome: await runner.run(root) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { runner, outcome: { kind: "failed", reason } };
  }
};

export const askRunners = (runners: readonly Runner[], root: string): Promise<readonly Answer[]> =>
  Promise.all(runners.map((runner) => ask(runner, root)));

const filesReported = (outcome: RunnerOutcome): readonly string[] =>
  outcome.kind === "failed"
    ? []
    : [...new Set(outcome.findings.map((finding) => finding.file).filter((file) => file !== null))];

// two tools that write one file at the same moment undo each other's repairs
export async function repairInTurn(answers: readonly Answer[], root: string): Promise<boolean> {
  const [next, ...later] = answers;
  if (next === undefined) return false;

  const files = filesReported(next.outcome);
  const changed = files.length > 0 && (await next.runner.repair?.(root, files)) === true;
  return (await repairInTurn(later, root)) || changed;
}

export function delegatedClaims(answers: readonly Answer[]): readonly ClaimResult[] {
  if (answers.length === 0) return [];

  const failures: Finding[] = [];
  const byClaim = new Map<string, { readonly runner: string; readonly findings: RunnerFinding[] }>();

  for (const { runner, outcome } of answers) {
    if (outcome.kind === "failed") {
      failures.push({
        severity: "error",
        message: `${runner.name} did not run: ${outcome.reason}`,
        file: null,
        start: null,
      });
      continue;
    }

    for (const finding of outcome.findings) {
      const name = claimNameOf(runner.name, finding.category);
      const existing = byClaim.get(name);
      if (existing === undefined) byClaim.set(name, { runner: runner.name, findings: [finding] });
      else existing.findings.push(finding);
    }
  }

  const delegated: ClaimResult[] = [...byClaim.entries()]
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([claim, { runner, findings }]) => ({
      claim,
      guidance: findingGuidance(runner, findings),
      findings: findings.map((finding) => ({
        severity: finding.severity,
        message: finding.message,
        file: finding.file,
        start: finding.start,
        ...(finding.group === undefined ? {} : { group: finding.group }),
      })),
    }));

  return [{ claim: RUNNERS_RAN_CLAIM, guidance: RAN_GUIDANCE, findings: failures }, ...delegated];
}
