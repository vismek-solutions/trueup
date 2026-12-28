import { relative } from "node:path";
import picomatch from "picomatch";
import { toPosix } from "../paths/posix.ts";
import { nested } from "./nesting.ts";
import type { Protection, ProtectionRule } from "../ports/protection.ts";
import type { Decision, Verdict } from "../ports/proposal.ts";

export const CLAIM = "no-edit-changes-the-rules-themselves";

const ASK_GUIDANCE = `An agent is asking to change a protected file.

Approve it if this is setup, or a change you meant to make.

Refuse it if a check was failing just before this. Editing this file is how a failing check gets switched off.`;

const DENY_GUIDANCE = `This file is protected. Changing it to make a check pass switches the check off and leaves no trace.

Do this:
- If the code is wrong, fix the code.
- If the rule is wrong, say so, leave the check failing, and let a person decide.`;

const WRITTEN_GUIDANCE = `This file is protected, and the edit to it is already written.

Do this:
- If the user approved this edit, go on.
- If nobody was asked, tell the user what changed and let them decide whether it stays.
- Leave the edit in place until they have decided.`;

const ALLOW: Decision = { verdict: "allow", reasons: [] };

const ASKS_NOBODY = new Set(["acceptEdits", "auto", "dontAsk", "bypassPermissions"]);

export interface ProtectionInput {
  readonly root: string;
  readonly paths: readonly string[];
  readonly always: readonly string[];
  readonly protect: Protection | undefined;
  readonly mode: string | null;
  readonly written: boolean;
}

const guidanceFor = (verdict: Verdict, written: boolean): string => {
  if (written) return WRITTEN_GUIDANCE;
  return verdict === "deny" ? DENY_GUIDANCE : ASK_GUIDANCE;
};

const ruleIn = (protect: Protection | undefined): ProtectionRule => {
  if (protect === undefined) return {};
  return Array.isArray(protect) ? { paths: protect } : (protect as ProtectionRule);
};

export const pathsIn = (protect: Protection | undefined): readonly string[] => ruleIn(protect).paths ?? [];

export const exceptionsIn = (protect: Protection | undefined): readonly string[] => ruleIn(protect).except ?? [];

const verdictIn = (protect: Protection | undefined): Verdict => ruleIn(protect).decision ?? "ask";

export const rulebookGuarded = (protect: Protection | undefined): boolean => verdictIn(protect) !== "allow";

const sameIgnoringCase = (one: string, other: string): boolean => one.toLowerCase() === other.toLowerCase();

export const listedIn = (root: string, patterns: readonly string[]): ((path: string) => boolean) => {
  const matches = picomatch([...patterns], { dot: true, nocase: true });
  return (path) => matches(toPosix(relative(root, path)));
};

export const openIn = (root: string, protect: Protection | undefined): ((path: string) => boolean) =>
  rulebookGuarded(protect) ? listedIn(root, exceptionsIn(protect)) : () => true;

const heldBy = ({ root, always, protect }: ProtectionInput): ((path: string) => boolean) => {
  const isOpen = openIn(root, protect);
  const isListed = listedIn(root, pathsIn(protect));
  return (path) =>
    !isOpen(path) && (always.some((held) => sameIgnoringCase(held, path)) || isListed(path));
};

const settled = (protect: Protection | undefined, mode: string | null): Verdict => {
  if (verdictIn(protect) === "deny") return "deny";
  return mode !== null && ASKS_NOBODY.has(mode) ? "deny" : "ask";
};

export function protectionOf(input: ProtectionInput): Decision {
  const { root, paths, protect, mode, written } = input;
  const held = paths.filter(heldBy(input));
  if (held.length === 0) return ALLOW;

  const verdict = settled(protect, mode);
  const where = held.map((path) => toPosix(relative(root, path)) || path).join(", ");

  return { verdict, reasons: [`${CLAIM}  ${where}\n${nested(guidanceFor(verdict, written))}`] };
}
