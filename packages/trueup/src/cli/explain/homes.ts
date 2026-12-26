import { basename, dirname, join } from "node:path";
import { reachOf, type Homes, type Rulebook } from "../../main.ts";
import { items, listed, spoken, tagged } from "../tags.ts";
import type { FullDirectory } from "./crowding.ts";

export interface Home {
  readonly zone: string;
  readonly where: string | null;
  readonly full: FullDirectory | null;
}

const reachedBy = (rules: Rulebook, zone: string): readonly string[] => reachOf({ ...rules, zone }).mayReach;

const closureOf = (rules: Rulebook, from: readonly string[]): ReadonlySet<string> => {
  const seen = new Set(from);
  const pending = Array.from(seen);

  for (let zone = pending.pop(); zone !== undefined; zone = pending.pop()) {
    for (const next of reachedBy(rules, zone)) {
      if (seen.has(next)) continue;
      seen.add(next);
      pending.push(next);
    }
  }

  return seen;
};

export interface HomeLinesInput extends Homes {
  readonly rules: Rulebook;
  readonly homes: readonly Home[];
}

const closesACycle = ({ rules, needs, readers }: HomeLinesInput): boolean => {
  const reached = closureOf(rules, needs);
  return readers.some((reader) => reached.has(reader));
};

const shallowest = (files: readonly string[]): string | undefined => {
  let nearest: string | undefined;

  for (const file of files) {
    if (nearest === undefined || dirname(file).length < dirname(nearest).length) nearest = file;
  }

  return nearest;
};

export const probeFor = (files: readonly string[]): string | null => {
  const file = shallowest(files);
  if (file === undefined) return null;

  const name = basename(file);
  return join(dirname(file), `probe${name.slice(name.indexOf("."))}`);
};

const placed = ({ zone, where, full }: Home): string => {
  if (where === null) return zone;
  if (full === null) return `${zone}, at ${where}`;
  if (full.takesSubdirectory) return `${zone}, in a subdirectory of ${where}, because ${where} is full`;
  return `${zone}, at ${where}, which is full, so move a file out of it first`;
};

const DECLARE_ONE = "declare one, named for what it holds rather than for being shared";

const shutOutOf = (only: string, { rules, needs, readers }: HomeLinesInput): readonly string[] => {
  const counts = `only ${only} counts as a reader, so colocation reports this file in every other zone`;
  const apart = spoken(readers.filter((reader) => !reachedBy(rules, reader).includes(only)));
  if (apart !== "") {
    return [
      `${counts}, and ${apart} may not reach ${only}`,
      `give what ${apart} does with it a home in a zone without a role, so a second zone reads it`,
    ];
  }

  const barred = spoken(needs.filter((need) => !reachedBy(rules, only).includes(need)));
  return [
    `${counts}, and ${only} may not reach ${barred}`,
    `keep in ${only} what only it uses, and hand it what comes from ${barred} as an argument`,
  ];
};

const deadEnd = (input: HomeLinesInput): readonly string[] => {
  const { needs, readers, reported, onlyReader, onlyTests } = input;
  if (onlyReader !== null) return shutOutOf(onlyReader, input);
  if (onlyTests) {
    return ["only tests read it, so colocation reports it in every zone without the tests role", "declare one with that role"];
  }

  if (closesACycle(input)) {
    return [
      `a zone reaching ${spoken(needs)} and read by ${spoken(readers)} would close a cycle, because ${spoken(needs)} already reaches ${spoken(readers)}`,
      "this is two files rather than one: split it along the zones it reaches",
    ];
  }

  if (reported.length > 0) {
    return ["colocation reports it in every zone that may hold it, because only one other zone reads it there", DECLARE_ONE];
  }

  const both = [
    ...(needs.length === 0 ? [] : [`reach ${spoken(needs)}`]),
    ...(readers.length === 0 ? [] : [`be read by ${spoken(readers)}`]),
  ];
  return [`no zone may ${both.join(" and ")} at once, and a zone that may would close no cycle`, DECLARE_ONE];
};

const reportedLines = ({ reported }: HomeLinesInput): readonly string[] => {
  const zones = new Map<string, readonly string[]>();
  for (const { zone, message } of reported) zones.set(message, [...(zones.get(message) ?? []), zone]);
  if (zones.size === 0) return [];

  return listed(
    "reported-by-colocation",
    [...zones].map(([message, held]) => `${spoken(held)}: ${message}`),
  );
};

export const homeLines = (input: HomeLinesInput): readonly string[] =>
  tagged("new-file", [
    ...listed("reaches", input.needs),
    ...listed("read-by", input.readers),
    ...tagged("may-live", input.homes.length > 0 ? items(input.homes.map(placed)) : ["nowhere", ...deadEnd(input)]),
    ...reportedLines(input),
  ]);
