import type { Verdict } from "./proposal.ts";

export interface ProtectionRule {
  readonly paths?: readonly string[] | undefined;
  /** Files an agent may edit, whichever other part of the setting holds them. */
  readonly except?: readonly string[] | undefined;
  readonly decision?: Verdict | undefined;
}

export type Protection = readonly string[] | ProtectionRule;

/** What each file holds, as one short text by its path. A file that does not exist has no entry. */
export type FileStates = Readonly<Record<string, string>>;
