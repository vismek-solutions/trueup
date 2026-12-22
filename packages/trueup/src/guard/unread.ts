import { nested } from "./nesting.ts";

const ROOT_READ =
  "Until it is repaired, no edit is checked. The rulebooks, the baseline and the files listed under `protect` are still protected as usual.";

const ROOT_UNREAD = "Until it is repaired, no edit is checked and no file is protected.";

export interface Unread {
  readonly reason: string;
  readonly rootRead: boolean;
}

export const unreadNotice = ({ reason, rootRead }: Unread): string =>
  [
    `trueup did not check this edit, because ${rootRead ? "a rulebook" : "the root rulebook"} could not be read.`,
    nested(reason),
    rootRead ? ROOT_READ : ROOT_UNREAD,
  ].join("\n\n");
