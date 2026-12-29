import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import type { Decision, HookRequest } from "../ports/proposal.ts";
import { type Reaches, reachOf } from "./serena/sweep.ts";
import { stringOf } from "./tool-output.ts";

const MCP_TOOL = /^mcp__.+?__(.+)$/;

const SERENA_REPLACE = "replace_content";

const SERENA_SWEEP = "replace_in_files";

const EDITS_BEYOND_ITS_PATH = new Set(["rename_symbol", "safe_delete_symbol", SERENA_SWEEP]);

const REVIEW_EVENTS = new Set(["PostToolUse", "postToolUse"]);

export type Host = "claude" | "cursor";

// the hook's matcher picks the server, so any server name carries the same tool
const mcpToolOf = (tool: string): string | null => MCP_TOOL.exec(tool)?.[1] ?? null;

interface HookPayload {
  readonly hook_event_name?: unknown;
  readonly cursor_version?: unknown;
  readonly permission_mode?: unknown;
  readonly tool_name?: unknown;
  readonly tool_input?: Record<string, unknown>;
}

interface Replacement {
  readonly from: string | null;
  readonly to: string | null;
  readonly all: boolean;
}

const editedText = (path: string, { from, to, all }: Replacement): string | null => {
  if (from === null || to === null) return null;

  let current: string;
  try {
    current = readFileSync(path, "utf8");
  } catch {
    return null;
  }
  if (!current.includes(from)) return null;
  return all ? current.replaceAll(from, () => to) : current.replace(from, () => to);
};

type TextAfter = (path: string, input: Record<string, unknown>) => string | null;

const BUILT_IN_EDITS = new Map<string, TextAfter>([
  ["Write", (_path, input) => stringOf(input.content)],
  [
    "Edit",
    (path, input) =>
      editedText(path, {
        from: stringOf(input.old_string),
        to: stringOf(input.new_string),
        all: input.replace_all === true,
      }),
  ],
]);

// only the language server knows where a symbol ends, so the text after the edit stays unknown
const UNFORESEEN: TextAfter = () => null;

const MCP_EDITS = new Map<string, TextAfter>([
  [
    SERENA_REPLACE,
    (path, input) =>
      input.mode === "literal"
        ? editedText(path, {
            from: stringOf(input.needle),
            to: stringOf(input.repl),
            all: input.allow_multiple_occurrences === true,
          })
        : null,
  ],
  ["replace_symbol_body", UNFORESEEN],
  ["insert_after_symbol", UNFORESEEN],
  ["insert_before_symbol", UNFORESEEN],
  ["rename_symbol", UNFORESEEN],
  ["safe_delete_symbol", UNFORESEEN],
]);

const textAfterOf = (tool: string): TextAfter | undefined => {
  const served = mcpToolOf(tool);
  return served === null ? BUILT_IN_EDITS.get(tool) : MCP_EDITS.get(served);
};

const fileIn = (root: string, input: Record<string, unknown>): string | null => {
  const absolute = stringOf(input.file_path);
  if (absolute !== null) return absolute;

  const named = stringOf(input.relative_path);
  if (named === null || named === "") return null;
  return isAbsolute(named) ? named : join(root, named);
};

const requestBefore = (tool: string, input: Record<string, unknown>, root: string): HookRequest | null => {
  const path = fileIn(root, input);
  const textAfter = textAfterOf(tool);
  if (path === null || textAfter === undefined) return null;

  const text = textAfter(path, input);
  return text === null ? { kind: "opaque", path } : { kind: "propose", proposal: { path, text } };
};

interface Call {
  readonly tool: string;
  readonly input: Record<string, unknown>;
  readonly written: boolean;
}

const callIn = (payload: unknown): Call | null => {
  if (payload === null || typeof payload !== "object") return null;
  const { hook_event_name: event, tool_name: tool, tool_input: input } = payload as HookPayload;
  if (input === undefined || typeof tool !== "string") return null;
  return { tool, input, written: typeof event === "string" && REVIEW_EVENTS.has(event) };
};

export function requestFrom(payload: unknown, root: string): HookRequest | null {
  const call = callIn(payload);
  if (call === null) return null;

  const { tool, input, written } = call;
  if (!written) return requestBefore(tool, input, root);

  const path = fileIn(root, input);
  const spread = path === null || EDITS_BEYOND_ITS_PATH.has(mcpToolOf(tool) ?? tool);
  return { kind: "review", path, spread };
}

/** A replacement across files, before it runs or after it has written. */
export interface Sweep {
  readonly written: boolean;
  readonly reaches: Reaches;
  readonly sparing: string;
  readonly mode: string | null;
  readonly host: Host;
}

const SPARING = "To change only the other files, name the protected ones in `paths_exclude_glob`.";

export const sweepIn = (payload: unknown): Sweep | null => {
  const call = callIn(payload);
  if (call === null || mcpToolOf(call.tool) !== SERENA_SWEEP) return null;

  const { input, written } = call;
  const reaches = reachOf(input);
  return reaches === null
    ? null
    : { written, reaches, sparing: SPARING, mode: modeOf(payload), host: hostOf(payload) };
};

export const rebased = (request: HookRequest, path: string): HookRequest =>
  request.kind === "propose" ? { ...request, proposal: { ...request.proposal, path } } : { ...request, path };

// Cursor accepts ask on preToolUse without asking anyone
export function modeOf(payload: unknown): string | null {
  if (hostOf(payload) === "cursor") return "dontAsk";
  if (payload === null || typeof payload !== "object") return null;
  return stringOf((payload as HookPayload).permission_mode);
}

export function hostOf(payload: unknown): Host {
  if (payload === null || typeof payload !== "object") return "claude";
  return stringOf((payload as HookPayload).cursor_version) === null ? "claude" : "cursor";
}

const rulingOf = (decision: Decision): object => {
  if (decision.verdict === "allow") return {};

  const headline =
    decision.verdict === "deny"
      ? "This edit is refused by the project's architecture rules."
      : "This edit needs your approval under the project's architecture rules.";

  return {
    permissionDecision: decision.verdict,
    permissionDecisionReason: [headline, ...decision.reasons].join("\n\n"),
  };
};

export interface Telling {
  readonly notice?: string | null;
  readonly host?: Host;
}

export function verdictFor(
  decision: Decision,
  { notice = null, host = "claude" }: Telling = {},
): string | null {
  const allowed = decision.verdict === "allow";
  const told = notice ?? (allowed ? decision.reasons.join("\n\n") : "");
  if (allowed && told === "") return null;

  const ruling = { hookEventName: "PreToolUse", ...rulingOf(decision) };
  if (told === "") return JSON.stringify({ hookSpecificOutput: ruling });

  const shown = notice === null ? {} : { systemMessage: notice };
  return JSON.stringify({
    ...(host === "cursor" ? { additional_context: told } : shown),
    hookSpecificOutput: { ...ruling, additionalContext: told },
  });
}

interface Outcome {
  readonly broke: boolean;
  readonly failing: boolean;
  readonly spread: boolean;
}

const headlineFor = ({ broke, failing, spread }: Outcome): string => {
  if (!broke && failing) {
    return "That edit is written. The change as a whole breaks a rule now, so the full check fails until this is settled.";
  }
  if (!broke) return "Nothing is broken, but this is worth knowing before you go on.";

  return spread
    ? "That change could have touched any file, so this is the whole project. Some of it may pre-date the change; repair what the change caused."
    : "That edit is written, and it breaks one of the project's architecture rules. Repair it before moving on.";
};

export interface Framing extends Telling {
  readonly spread: boolean;
  readonly failing?: boolean;
  readonly notes?: readonly string[];
}

export function contextFor(
  decision: Decision,
  { spread, failing = false, notes = [], notice = null, host = "claude" }: Framing,
): string | null {
  const broke = decision.verdict !== "allow";
  const headline = headlineFor({ broke, failing, spread });
  const judged = broke || notes.length > 0 ? [headline, ...decision.reasons, ...notes] : [];
  const told = notice === null ? judged : [...judged, notice];
  if (told.length === 0) return null;

  const said = told.join("\n\n");
  const claude = { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: said } };
  // Cursor reads only a top-level additional_context after a tool runs
  return JSON.stringify(host === "cursor" ? { additional_context: said, ...claude } : claude);
}
