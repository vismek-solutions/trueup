import { type Host, hostOf } from "../claude-code-hook.ts";
import { objectOf, stringOf } from "../tool-output.ts";

const MOMENTS = new Map<string, "before" | "after">([
  ["pretooluse", "before"],
  ["posttooluse", "after"],
  ["posttoolusefailure", "after"],
]);

export interface CommandEvent {
  readonly session: string;
  readonly event: string;
  readonly moment: "before" | "after";
  readonly background: boolean;
  readonly host: Host;
}

export interface Message {
  readonly user: string;
  readonly agent: string;
}

// the hook's matcher picks the tool, and every shell tool names its command the same way
export const commandIn = (payload: unknown): CommandEvent | null => {
  const { session_id, hook_event_name, tool_input, tool_response } = objectOf(payload) ?? {};
  const session = stringOf(session_id);
  const event = stringOf(hook_event_name) ?? "";
  const moment = MOMENTS.get(event.toLowerCase());
  if (session === null || moment === undefined || stringOf(objectOf(tool_input)?.command) === null) return null;

  // a command that reaches its time limit goes on in the background too, and only the answer says so
  const background = stringOf(objectOf(tool_response)?.backgroundTaskId) !== null;
  return { session, event, moment, background, host: hostOf(payload) };
};

export const messageFor = ({ event, host }: CommandEvent, { user, agent }: Message): string =>
  JSON.stringify({
    ...(host === "cursor" ? { additional_context: agent } : { systemMessage: user }),
    hookSpecificOutput: { hookEventName: event, additionalContext: agent },
  });
