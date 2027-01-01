import { relative } from "node:path";
import { messageFor, type ToolEvent } from "../../adapters/commands/hook.ts";
import type { Ledger, Snapshot, Watched } from "../../adapters/commands/ledger.ts";
import { changesBetween, changesTold, type Occasion, onlyShrank } from "../../guard/changed.ts";
import type { Start } from "./asked.ts";

export interface Compared {
  readonly during: Occasion["during"];
  readonly event: ToolEvent;
  readonly last: Ledger;
  readonly now: Snapshot;
}

export const sessionOf = ({ session }: ToolEvent, { config = "" }: Start): string => `${session} ${config}`;

const nameIn = ({ roots }: Watched, path: string): string => {
  const root = roots[0]?.root;
  const place = root === undefined ? path : relative(root, path);
  return place.startsWith("..") ? path : place;
};

export const toldSince = ({ during, event, last, now }: Compared): string | null => {
  const changes = changesBetween(last.states, now.states)
    .filter(({ path, how }) => how !== "changed" || !onlyShrank(last.accepted?.[path], now.accepted?.[path]))
    .map((change) => ({ ...change, path: nameIn(last.watched, change.path) }));
  if (changes.length === 0) return null;
  return messageFor(event, changesTold(changes, { during, before: last.branch, now: now.branch }));
};
