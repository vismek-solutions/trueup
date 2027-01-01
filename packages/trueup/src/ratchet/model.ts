import type { Baseline, BaselineEntry } from "../ports/baseline.ts";
import type { Finding, Report } from "../report/model.ts";

export interface Pruning {
  readonly kept: Baseline;
  readonly retired: readonly BaselineEntry[];
  readonly missed: readonly Finding[];
}

export interface RatchetResult {
  readonly report: Report;
  readonly known: number;
  readonly stale: number;
}

export interface Acceptance {
  readonly added: readonly BaselineEntry[];
  readonly retired: readonly BaselineEntry[];
  readonly first: boolean;
}
