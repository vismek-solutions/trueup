import { relative } from "node:path";
import { type CommandEvent, messageFor } from "../../adapters/commands/hook.ts";
import {
  type Ledger,
  readLedger,
  type Snapshot,
  type Watched,
  writeLedger,
} from "../../adapters/commands/ledger.ts";
import { branchAt } from "../../adapters/git/branch.ts";
import { rulebooksInCheckoutAbove } from "../../config/load.ts";
import { changesBetween, changesTold, NOTHING_TO_COMPARE } from "../../guard/changed.ts";
import type { Start } from "./asked.ts";
import { statesOf, watchedFrom } from "./watched.ts";

const nameIn = ({ roots }: Watched, path: string): string => {
  const root = roots[0]?.root;
  const place = root === undefined ? path : relative(root, path);
  return place.startsWith("..") ? path : place;
};

const snapshotOf = (watched: Watched): Snapshot => {
  const root = watched.roots[0]?.root;
  return { states: statesOf(watched), branch: root === undefined ? null : branchAt(root) };
};

const toldSince = (last: Ledger, now: Snapshot, event: CommandEvent): string | null => {
  const changes = changesBetween(last.states, now.states).map((change) => ({
    ...change,
    path: nameIn(last.watched, change.path),
  }));
  if (changes.length === 0) return null;
  return messageFor(event, changesTold(changes, { before: last.branch, now: now.branch }));
};

const sessionOf = ({ session }: CommandEvent, { config = "" }: Start): string => `${session} ${config}`;

const answerBefore = async (start: Start, event: CommandEvent): Promise<string | null> => {
  const watched = await watchedFrom(start);
  const session = sessionOf(event, start);
  const last = readLedger(session);
  const told = last === null || last.unseen === null ? null : toldSince(last, snapshotOf(last.watched), event);

  const unseen = last?.unseen === "background" ? "background" : "command";
  writeLedger(session, { ...snapshotOf(watched), watched, unseen });
  return told;
};

const answerAfter = (start: Start, event: CommandEvent): string | null => {
  const session = sessionOf(event, start);
  const last = readLedger(session);
  if (last === null) {
    const guarded = rulebooksInCheckoutAbove(start.project ?? start.cwd).length > 0;
    return guarded ? messageFor(event, { user: NOTHING_TO_COMPARE, agent: NOTHING_TO_COMPARE }) : null;
  }

  // what to look at comes from before the command, since the command may have changed the rulebook that says it
  const now = snapshotOf(last.watched);
  const unseen = event.background || last.unseen === "background" ? "background" : null;
  writeLedger(session, { ...now, watched: last.watched, unseen });
  return toldSince(last, now, event);
};

export const commandAnswer = async (start: Start, event: CommandEvent): Promise<string | null> =>
  event.moment === "before" ? answerBefore(start, event) : answerAfter(start, event);
