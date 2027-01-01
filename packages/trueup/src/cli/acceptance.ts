import type { BaselineEntry } from "../ports/baseline.ts";
import type { Acceptance, Pruning } from "../ratchet/model.ts";
import { messageLines } from "../report/lines.ts";
import { plural } from "./render.ts";

export interface AcceptanceInput extends Acceptance {
  readonly total: number;
  readonly path: string;
}

const entryLines = (entry: BaselineEntry): string[] =>
  messageLines({
    message: entry.message,
    head: entry.file === null ? "    " : `    ${entry.file}  `,
    indent: "        ",
  });

const byClaim = (entries: readonly BaselineEntry[]): Map<string, BaselineEntry[]> => {
  const groups = new Map<string, BaselineEntry[]>();
  for (const entry of entries) groups.set(entry.claim, [...(groups.get(entry.claim) ?? []), entry]);
  return groups;
};

interface RowsInput {
  readonly entries: readonly BaselineEntry[];
  readonly word: string;
  readonly width: number;
  readonly detail: boolean;
}

const rowsFor = ({ entries, word, width, detail }: RowsInput): string[] =>
  [...byClaim(entries)].flatMap(([claim, found]) => [
    `${claim.padEnd(width)}${found.length} ${word}`,
    ...(detail ? found.flatMap(entryLines) : []),
  ]);

const widthFor = (entries: readonly BaselineEntry[]): number =>
  Math.max(44, ...entries.map((entry) => entry.claim.length + 2));

export interface PruningInput extends Pruning {
  readonly path: string;
}

export function renderPruning({ path, kept, retired, missed }: PruningInput): string {
  if (missed.length > 0) {
    return [
      `nothing removed from ${path}, because this run may have missed findings. Fix this first:`,
      "",
      ...missed.flatMap((finding) => messageLines({ message: finding.message, head: "    ", indent: "        " })),
    ].join("\n");
  }

  const left = `${kept.entries.length} left`;
  if (retired.length === 0) return `nothing to remove from ${path} · ${left}`;

  return [
    `removed ${retired.length} ${retired.length === 1 ? "entry" : "entries"} from ${path} · ${left}`,
    "",
    ...rowsFor({ entries: retired, word: "removed", width: widthFor(retired), detail: true }),
  ].join("\n");
}

export function renderAcceptance({ total, path, added, retired, first }: AcceptanceInput): string {
  const head = `accepted ${plural(total, "finding")} into ${path}`;
  const changed = [...added, ...retired];
  if (changed.length === 0) return `${head} · nothing changed`;

  const width = widthFor(changed);
  const counts = [
    ...(added.length === 0 ? [] : [first ? "the first baseline" : `${added.length} new`]),
    ...(retired.length === 0 ? [] : [`${retired.length} retired`]),
  ];

  return [
    `${head} · ${counts.join(" · ")}`,
    "",
    ...rowsFor({ entries: added, word: "new", width, detail: !first }),
    ...rowsFor({ entries: retired, word: "retired", width, detail: false }),
  ].join("\n");
}
