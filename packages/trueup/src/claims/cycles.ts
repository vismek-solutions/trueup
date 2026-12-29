import type { Project } from "../project/model.ts";
import type { ProjectClaim } from "./model.ts";

const GUIDANCE = `These zones import each other in a cycle, so none can be read, tested or moved alone.

Do this:
- Decide which zone owns the concept they share, and give the rest a one-way dependency on it.
- If no zone owns it, move it to a new zone they may all reach.

Not the fix: adding a boundary rule. The imports are what has to change.`;

interface Crossing {
  readonly from: string;
  readonly fromZone: string;
  readonly declaredZone: string;
}

const crossingsIn = (project: Project): readonly Crossing[] =>
  project
    .reaches()
    .flatMap(({ from, fromZone, declaredZone }) =>
      fromZone === null || declaredZone === null || fromZone === declaredZone ? [] : [{ from, fromZone, declaredZone }],
    );

type Reaches = ReadonlyMap<string, ReadonlySet<string>>;

const reachesOf = (crossings: readonly Crossing[]): Reaches => {
  const reaches = new Map<string, Set<string>>();

  for (const { fromZone, declaredZone } of crossings) {
    const targets = reaches.get(fromZone) ?? new Set<string>();
    targets.add(declaredZone);
    reaches.set(fromZone, targets);
  }

  return reaches;
};

const readersIn = (cycle: readonly string[], crossings: readonly Crossing[]): readonly string[] => [
  ...new Set(
    crossings
      .filter(({ fromZone, declaredZone }) => cycle.includes(fromZone) && cycle.includes(declaredZone))
      .map(({ from }) => from),
  ),
];

const reachedFrom = (start: string, reaches: Reaches): ReadonlySet<string> => {
  const seen = new Set<string>();
  const pending = [...(reaches.get(start) ?? [])];

  while (pending.length > 0) {
    const zone = pending.pop();
    if (zone === undefined || seen.has(zone)) continue;
    seen.add(zone);
    pending.push(...(reaches.get(zone) ?? []));
  }

  return seen;
};

const cyclesIn = (reaches: Reaches): string[][] => {
  const closure = new Map([...reaches.keys()].map((zone) => [zone, reachedFrom(zone, reaches)]));
  const looping = [...closure]
    .filter(([zone, reached]) => reached.has(zone))
    .map(([zone]) => zone)
    .sort();

  const cycles: string[][] = [];
  const grouped = new Set<string>();

  for (const zone of looping) {
    if (grouped.has(zone)) continue;

    const cycle = looping.filter(
      (other) => closure.get(zone)?.has(other) === true && closure.get(other)?.has(zone) === true,
    );
    for (const member of cycle) grouped.add(member);
    cycles.push(cycle);
  }

  return cycles;
};

const listed = (zones: readonly string[]): string =>
  `${zones.slice(0, -1).join(", ")} and ${zones[zones.length - 1] ?? ""}`;

export const cycleClaim: ProjectClaim = {
  name: "no-zones-form-a-cycle",
  check: ({ project }) => {
    const crossings = crossingsIn(project);
    return {
      findings: cyclesIn(reachesOf(crossings)).map((cycle) => ({
        severity: "error" as const,
        message: `zones ${listed(cycle)} form an import cycle`,
        file: null,
        start: null,
        symbols: cycle,
        readers: readersIn(cycle, crossings),
      })),
      guidance: GUIDANCE,
    };
  },
};
