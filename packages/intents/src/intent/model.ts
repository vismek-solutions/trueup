export type CheckKind = "test" | "person";

export interface Claim {
  readonly id: string;
  readonly says: string;
  readonly check: CheckKind;
}

export interface Intent {
  readonly file: string;
  readonly id: string;
  readonly goal: string;
  readonly covers: readonly string[];
  readonly claims: readonly Claim[];
}

export interface Problem {
  readonly file: string;
  readonly says: string;
  readonly fix: string;
}
