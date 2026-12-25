import { nested } from "./nesting.ts";

const ROOT_READ =
  "Until it is repaired, no edit is checked. The rulebooks, the baseline, the hook settings and the files listed under `protect` are still protected as usual.";

const ROOT_UNREAD = "Until it is repaired, no edit is checked and no file is protected.";

const CONSEQUENCES = {
  "a rulebook": ROOT_READ,
  "the root rulebook": ROOT_UNREAD,
  "the baseline": ROOT_READ,
} satisfies Record<string, string>;

export interface Unread {
  readonly file: keyof typeof CONSEQUENCES;
  readonly reason: string;
}

export const unreadNotice = ({ file, reason }: Unread): string =>
  [
    `trueup did not check this edit, because ${file} could not be read.`,
    nested(reason),
    CONSEQUENCES[file],
  ].join("\n\n");
