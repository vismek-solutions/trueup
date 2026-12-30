import type { TestsOfFile } from "./tests.ts";

export type Status = "fails" | "not run" | "unstable" | "no test" | "not signed" | "passes";

export const BLOCKS: Readonly<Record<Status, boolean>> = {
  fails: true,
  "not run": true,
  unstable: true,
  "no test": false,
  "not signed": false,
  passes: false,
};

const WORST_FIRST: readonly Status[] = ["fails", "not run", "unstable", "no test", "not signed", "passes"];

export interface Finding {
  readonly status: Status;
  readonly file?: string;
  readonly title?: string;
  readonly says: string;
  readonly fix?: string;
}

export interface JudgedClaim {
  readonly id: string;
  readonly says: string;
  readonly status: Status;
  readonly findings: readonly Finding[];
}

export interface JudgedIntent {
  readonly file: string;
  readonly id: string;
  readonly goal: string;
  readonly about: string | undefined;
  readonly claims: readonly JudgedClaim[];
  // undefined without results, since only a run shows which tests there are
  readonly technical: readonly TestsOfFile[] | undefined;
}

// a claim with no finding has no evidence, so it can never read as passing
export const worstOf = (findings: readonly Finding[]): Status =>
  WORST_FIRST.find((status) => findings.some((finding) => finding.status === status)) ?? "no test";
