import { type Host, hostOf } from "../claude-code-hook.ts";
import { objectOf, stringOf } from "../tool-output.ts";

const MOMENTS = new Map<string, "before" | "after">([
  ["pretooluse", "before"],
  ["posttooluse", "after"],
  ["posttoolusefailure", "after"],
]);

export interface ToolEvent {
  readonly session: string;
  readonly event: string;
  readonly moment: "before" | "after";
  readonly host: Host;
}

export interface CommandEvent extends ToolEvent {
  readonly background: boolean;
}

export interface Message {
  readonly user: string;
  readonly agent: string;
}

export const eventIn = (payload: unknown): ToolEvent | null => {
  const { session_id, hook_event_name } = objectOf(payload) ?? {};
  const session = stringOf(session_id);
  const event = stringOf(hook_event_name) ?? "";
  const moment = MOMENTS.get(event.toLowerCase());
  return session === null || moment === undefined ? null : { session, event, moment, host: hostOf(payload) };
};

// the hook's matcher picks the tool, and every shell tool names its command the same way
export const commandIn = (payload: unknown): CommandEvent | null => {
  const { tool_input, tool_response } = objectOf(payload) ?? {};
  const event = eventIn(payload);
  if (event === null || stringOf(objectOf(tool_input)?.command) === null) return null;

  // a command that reaches its time limit goes on in the background too, and only the answer says so
  return { ...event, background: stringOf(objectOf(tool_response)?.backgroundTaskId) !== null };
};

export const messageFor = ({ event, host }: ToolEvent, { user, agent }: Message): string =>
  JSON.stringify({
    ...(host === "cursor" ? { additional_context: agent } : { systemMessage: user }),
    hookSpecificOutput: { hookEventName: event, additionalContext: agent },
  });
