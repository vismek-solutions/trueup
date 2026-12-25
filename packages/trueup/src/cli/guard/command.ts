import { relative } from "node:path";
import { type CommandEvent, messageFor } from "../../adapters/commands/hook.ts";
import { type Ledger, readLedger, type Watched, writeLedger } from "../../adapters/commands/ledger.ts";
import { rulebooksInCheckoutAbove } from "../../config/load.ts";
import { changesBetween, changesTold, NOTHING_TO_COMPARE } from "../../guard/changed.ts";
import type { FileStates } from "../../ports/protection.ts";
import type { Start } from "./asked.ts";
import { statesOf, watchedFrom } from "./watched.ts";

const nameIn = ({ roots }: Watched, path: string): string => {
  const root = roots[0]?.root;
  const place = root === undefined ? path : relative(root, path);
  return place.startsWith("..") ? path : place;
};

const toldSince = ({ watched, states }: Ledger, now: FileStates, event: CommandEvent): string | null => {
  const changes = changesBetween(states, now).map((change) => ({ ...change, path: nameIn(watched, change.path) }));
  return changes.length === 0 ? null : messageFor(event, changesTold(changes));
};

const sessionOf = ({ session }: CommandEvent, { config = "" }: Start): string => `${session} ${config}`;

const answerBefore = async (start: Start, event: CommandEvent): Promise<string | null> => {
  const watched = await watchedFrom(start);
  const session = sessionOf(event, start);
  const last = readLedger(session);
  const told = last === null || last.unseen === null ? null : toldSince(last, statesOf(last.watched), event);

  const unseen = last?.unseen === "background" ? "background" : "command";
  writeLedger(session, { watched, states: statesOf(watched), unseen });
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
  const states = statesOf(last.watched);
  const unseen = event.background || last.unseen === "background" ? "background" : null;
  writeLedger(session, { ...last, states, unseen });
  return toldSince(last, states, event);
};

export const commandAnswer = async (start: Start, event: CommandEvent): Promise<string | null> =>
  event.moment === "before" ? answerBefore(start, event) : answerAfter(start, event);
