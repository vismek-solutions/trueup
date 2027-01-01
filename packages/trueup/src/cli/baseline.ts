import { baselinePathIn, writeBaseline } from "../adapters/baseline-file.ts";
import type { Baseline } from "../ports/baseline.ts";
import { acceptanceOf, baselineOf, pruneBaseline } from "../ratchet/apply.ts";
import type { Report } from "../report/model.ts";
import { renderAcceptance, renderPruning } from "./acceptance.ts";
import { EXIT_CLEAN, EXIT_ERRORS } from "./command.ts";

export interface RewriteInput {
  readonly report: Report;
  readonly previous: Baseline;
  readonly root: string;
  readonly path: string;
  readonly write: (line: string) => void;
}

export type Rewrite = (input: RewriteInput) => number;

const acceptEverything: Rewrite = ({ report, previous, root, path, write }) => {
  const next = baselineOf(report, root);
  writeBaseline(baselinePathIn(root), next);
  write(renderAcceptance({ ...acceptanceOf({ next, previous, report }), total: next.entries.length, path }));

  return EXIT_CLEAN;
};

const removeRetired: Rewrite = ({ report, previous, root, path, write }) => {
  const pruning = pruneBaseline({ report, baseline: previous, root });
  write(renderPruning({ ...pruning, path }));
  if (pruning.missed.length > 0) return EXIT_ERRORS;
  if (pruning.retired.length > 0) writeBaseline(baselinePathIn(root), pruning.kept);

  return EXIT_CLEAN;
};

const REWRITES: Record<string, Rewrite> = {
  "--update-baseline": acceptEverything,
  "--prune-baseline": removeRetired,
};

export const BASELINE_FLAGS: readonly string[] = Object.keys(REWRITES);

export const baselineRewriteIn = (argv: readonly string[]): Rewrite | undefined =>
  Object.entries(REWRITES).find(([flag]) => argv.includes(flag))?.[1];
