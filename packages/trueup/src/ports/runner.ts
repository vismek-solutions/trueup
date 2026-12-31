import type { WrittenRoot } from "@vismek-solutions/trueup-schema";
import type { Severity } from "./severity.ts";

/** A linter as `trueup.yaml` names it. */
export type WrittenRunner = NonNullable<WrittenRoot["runners"]>[number];

export interface RunnerFinding {
  readonly category: string;
  readonly message: string;
  readonly file: string | null;
  readonly start: number | null;
  readonly severity: Severity;
  readonly group?: string | undefined;
  /** What the tool says to do about this one finding. */
  readonly hint?: string | undefined;
  /** How to read what the tool says about the rule behind it. */
  readonly explained?: string | undefined;
}

export type RunnerOutcome =
  | { readonly kind: "findings"; readonly findings: readonly RunnerFinding[] }
  | { readonly kind: "failed"; readonly reason: string };

export interface Runner {
  readonly name: string;
  readonly run: (root: string) => Promise<RunnerOutcome>;
  /** Repairs what the tool can and says whether that changed any of the files, the ones `run` reported. */
  readonly repair?: ((root: string, files: readonly string[]) => Promise<boolean>) | undefined;
  /** The entry of `trueup.yaml` that gives the same runner. A runner made by hand has none. */
  readonly written?: WrittenRunner | undefined;
}
