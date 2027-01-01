import type { FileStates } from "../ports/protection.ts";
import { nested } from "./nesting.ts";
import { CLAIM } from "./protected.ts";

export interface Change {
  readonly path: string;
  readonly how: "changed" | "added" | "removed";
}

const howOf = (before: string | undefined, now: string | undefined): Change["how"] => {
  if (before === undefined) return "added";
  return now === undefined ? "removed" : "changed";
};

export const changesBetween = (before: FileStates, now: FileStates): readonly Change[] =>
  [...new Set([...Object.keys(before), ...Object.keys(now)])]
    .filter((path) => before[path] !== now[path])
    .sort()
    .map((path) => ({ path, how: howOf(before[path], now[path]) }));

/** Whether the second list is the first one with something taken out. Equal entries count one by one. */
export const onlyShrank = (before: readonly string[] = [], now: readonly string[] = before): boolean => {
  const left = [...before];
  const held = now.every((entry) => {
    const at = left.indexOf(entry);
    if (at !== -1) left.splice(at, 1);
    return at !== -1;
  });
  return held && left.length > 0;
};

const HEADLINES = {
  command: "Protected files changed while a shell command was running.",
  replacement: "Protected files changed during a replacement across files.",
};

const FOR_THE_USER = "trueup left them as they are. Undo what you did not want.";

const FOR_THE_AGENT = `Do this:
- If the user asked for this change or made it, go on.
- If not, tell the user what changed and let them decide whether it stays.
- Leave the files as they are until they have decided.`;

export interface Occasion {
  readonly during: keyof typeof HEADLINES;
  readonly before?: string | null | undefined;
  readonly now?: string | null | undefined;
}

const switchTold = ({ before, now }: Occasion): readonly string[] => {
  if (!before || !now || before === now) return [];
  return [`Git switched from ${before} to ${now} in the same time, so this may be how the files look there.`];
};

export const changesTold = (
  changes: readonly Change[],
  occasion: Occasion,
): { readonly user: string; readonly agent: string } => {
  const listed = nested(changes.map(({ how, path }) => `${how}  ${path}`).join("\n"));
  const what = [HEADLINES[occasion.during], listed, ...switchTold(occasion)];
  return {
    user: [...what, FOR_THE_USER].join("\n\n"),
    agent: [CLAIM, ...what, FOR_THE_AGENT].join("\n\n"),
  };
};

export const NOTHING_TO_COMPARE = `trueup could not tell whether this command changed a protected file.

It has no record of the files from before the command. Check that the PreToolUse hook covers this tool too.`;
