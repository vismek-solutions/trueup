import { type Sweep, verdictFor } from "../../adapters/claude-code-hook.ts";
import type { ToolEvent } from "../../adapters/commands/hook.ts";
import { readLedger, writeLedger } from "../../adapters/commands/ledger.ts";
import { sourceOrNull } from "../../adapters/node-files.ts";
import type { FileStates } from "../../ports/protection.ts";
import { baseOf, protectionUnder, rootsFrom, type Start } from "./asked.ts";
import { sessionOf, toldSince } from "./compared.ts";
import { statesOf, watchedFrom } from "./watched.ts";

const notesOf = (event: ToolEvent, start: Start): string => `sweep ${sessionOf(event, start)}`;

const statesWhere = (states: FileStates, keeps: (path: string) => boolean): FileStates =>
  Object.fromEntries(Object.entries(states).filter(([path]) => keeps(path)));

const answerBefore = async (start: Start, sweep: Sweep, event: ToolEvent | null): Promise<string | null> => {
  const base = await baseOf(start, await rootsFrom(start));
  if (base === null) return null;

  const watched = await watchedFrom(start);
  const states = statesOf(watched);
  const paths = Object.keys(states).filter((path) => {
    const text = sourceOrNull(path);
    return text !== null && sweep.reaches({ root: base.root, path, text });
  });

  const { mode, host, sparing } = sweep;
  const { verdict, reasons } = protectionUnder(base, { start, paths, mode, written: false });
  const asked = new Set(verdict === "allow" ? [] : paths);
  if (event !== null) {
    const unasked = statesWhere(states, (path) => !asked.has(path));
    writeLedger(notesOf(event, start), { states: unasked, watched, unseen: null });
  }
  return verdict === "allow" ? null : verdictFor({ verdict, reasons: [...reasons, sparing] }, { host });
};

const answerAfter = (start: Start, event: ToolEvent | null): string | null => {
  const last = event === null ? null : readLedger(notesOf(event, start));
  if (event === null || last === null) return null;

  // a replacement adds no file, so one that is not in the notes is one the user was asked about
  const states = statesWhere(statesOf(last.watched), (path) => path in last.states);
  return toldSince({ during: "replacement", event, last, now: { states } });
};

export const sweepAnswer = async (
  start: Start,
  sweep: Sweep,
  event: ToolEvent | null,
): Promise<string | null> => (sweep.written ? answerAfter(start, event) : answerBefore(start, sweep, event));
