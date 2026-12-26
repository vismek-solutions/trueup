import type { Project } from "../../project/model.ts";
import type { Finding } from "../../report/model.ts";
import type { ZoneDefinition } from "../../zones/model.ts";
import type { BoundaryRule } from "../boundary.ts";
import { partReader } from "../isolation/groups.ts";
import { apartReader, type IsolationRule } from "../isolation/siblings.ts";
import type { Claim } from "../model.ts";
import { type Reading, type Reported, consumerOf, isKeptApart, listed } from "./consumer.ts";
import { type SymbolReach, type UnitOf, acrossZones, alsoReadAtHome, unitsReadingEach } from "./reach.ts";
import { type PlacementShape, placementGuidance } from "./remedies.ts";
import { type WalledFrom, importsMovedWith, importsOf, refusalReader, wallReader } from "./walls.ts";

interface Counting {
  readonly roles: ReadonlySet<string>;
  readonly shared: ReadonlySet<string>;
  readonly unitOf: UnitOf;
  readonly walledFrom: WalledFrom;
}

interface Counted {
  readonly reach: SymbolReach;
  readonly units: ReadonlySet<string>;
  readonly valueUnits: ReadonlySet<string>;
}

const countedIn = (project: Project, { roles, unitOf }: Counting): readonly Counted[] =>
  acrossZones(project)
    .map((reach) => {
      const unitsOf = (files: ReadonlySet<string>): ReadonlySet<string> =>
        new Set(
          [...files]
            .filter((file) => !roles.has(project.zoneOf(file) ?? ""))
            .map((file) => unitOf(reach.declaredIn, file)),
        );
      return { reach, units: unitsOf(reach.files), valueUnits: unitsOf(reach.valueReaders) };
    })
    .filter(({ valueUnits }) => valueUnits.size > 0);

const zonesReadByOne = (counted: readonly Counted[]): ReadonlySet<string> => {
  const readers = new Map<string, Set<string>>();

  for (const { reach, valueUnits } of counted) {
    const known = readers.get(reach.declaredZone) ?? new Set<string>();
    for (const unit of valueUnits) known.add(unit);
    readers.set(reach.declaredZone, known);
  }

  return new Set([...readers].filter(([, units]) => units.size === 1).map(([zone]) => zone));
};

const reportedIn = (project: Project, counting: Counting): readonly Reported[] => {
  const { roles, shared, walledFrom } = counting;
  const home = alsoReadAtHome(project);
  const counted = countedIn(project, counting);
  const readByOne = zonesReadByOne(counted);

  return counted.flatMap(({ reach, units }) => {
    const owners = [...reach.zones].filter((zone) => !roles.has(zone));
    const only = owners[0];
    if (owners.length !== 1 || only === undefined) return [];

    const unit = [...units][0];
    if (units.size !== 1 || unit === undefined) return [];

    const { declaredZone } = reach;
    const partwise = shared.has(declaredZone);
    if (partwise && readByOne.has(declaredZone) && walledFrom(declaredZone, only)) return [];

    const silenced = [...reach.zones].filter((zone) => roles.has(zone)).sort();
    const atHome = home.has(`${reach.declaredIn}\0${reach.symbol}`);
    return [{ reach, owner: only, unit, partwise, atHome, silenced }];
  });
};

const byFile = (reported: readonly Reported[]): [string, Reported[]][] => {
  const groups = new Map<string, Reported[]>();

  for (const entry of reported) {
    const found = groups.get(entry.reach.declaredIn);
    if (found === undefined) groups.set(entry.reach.declaredIn, [entry]);
    else found.push(entry);
  }

  return [...groups];
};

const readWithin = (project: Project, file: string): ReadonlySet<string> => {
  const names = new Set<string>();
  for (const used of project.referencesIn(file).values()) for (const name of used) names.add(name);

  return names;
};

const alsoBy = (atZone: boolean, atFile: boolean): string => {
  if (atZone && atFile) return "inside its zone and by this file as well";
  return atZone ? "inside its zone as well" : "by this file as well";
};

const saying = ({ reach, atHome }: Reported, where: string, atFile: boolean): string => {
  if (!atHome && !atFile) return `declares ${reach.symbol}, used only by ${where}`;

  const lead = atHome ? `used outside its zone only by ${where}` : `used only by ${where}`;
  return `declares ${reach.symbol}, ${lead}, and ${alsoBy(atHome, atFile)}`;
};

const uncounted = (silenced: readonly string[], project: Project): string => {
  const only = silenced[0];
  if (only === undefined) return "";
  if (silenced.length === 1) {
    return `, while ${only} reads it too but is ${project.roleOf(only)}, so it does not count`;
  }

  return `, while ${silenced.join(", ")} read it too but wear roles, so they do not count`;
};

interface Placed {
  readonly findings: readonly Finding[];
  readonly shapes: readonly PlacementShape[];
}

interface Seen {
  readonly atFile: boolean;
  readonly typed: boolean;
  readonly apart: boolean;
}

const moveFor = (atHome: boolean, apart: boolean): PlacementShape => {
  if (apart) return "keptApart";
  return atHome ? "homeReads" : "oneName";
};

const shapesOf = (entry: Reported, { atFile, typed, apart }: Seen): readonly PlacementShape[] => [
  moveFor(entry.atHome, apart),
  ...(atFile ? (["neighbour"] as const) : []),
  ...(entry.partwise ? (["partwise"] as const) : []),
  ...(typed ? (["typeReaders"] as const) : []),
  ...(entry.silenced.length === 0 ? [] : (["silenced"] as const)),
];

const eachDeclaration = (group: readonly Reported[], from: string, reading: Reading): Placed => {
  const { project } = reading;
  const kin = readWithin(project, from);
  const findings: Finding[] = [];
  const shapes: PlacementShape[] = [];

  for (const entry of group) {
    const atFile = kin.has(entry.reach.symbol);
    const where = consumerOf([entry], entry, reading);
    const said = `${saying(entry, where, atFile)}${uncounted(entry.silenced, project)}`;
    const lines = listed(entry, reading);

    shapes.push(...shapesOf(entry, { atFile, typed: lines.length > 0, apart: isKeptApart([entry], reading) }));
    findings.push({
      severity: "error" as const,
      message: lines.length === 0 ? said : [`${said}:`, ...lines].join("\n"),
      file: entry.reach.declaredIn,
      start: null,
      symbols: [entry.reach.symbol],
      group: entry.reach.declaredIn,
    });
  }

  return { findings, shapes };
};

const misplaced = (group: readonly Reported[], readBy: ReadonlySet<string>, reading: Reading): Placed => {
  const first = group[0];
  if (first === undefined) return { findings: [], shapes: [] };

  const units = new Set(group.map(({ unit }) => unit));
  const fileMoves = !reading.refusedIn(first.owner, importsOf(reading.project, first.reach.declaredIn));
  const wholeFile = fileMoves && units.size === 1 && readBy.size === 1 && readBy.has(first.unit);
  const onlyExport = group.length === 1 && reading.project.exportsOf(first.reach.declaredIn).length === 1;
  const apart = isKeptApart(group, reading);
  const divides = apart && !group.every((entry) => isKeptApart([entry], reading));
  if (!wholeFile || divides || (group.length === 1 && !onlyExport)) {
    return eachDeclaration(group, first.reach.declaredIn, reading);
  }

  const where = consumerOf(group, first, reading);
  const silenced = [...new Set(group.flatMap((entry) => entry.silenced))].sort();
  const reads = onlyExport
    ? `declares ${first.reach.symbol}, used only by ${where}`
    : `declares ${group.length} exports, all used only by ${where}`;
  const what = onlyExport ? "declaration" : "declarations";
  const moves = apart ? "" : `, so the file is in the wrong directory rather than the ${what}`;

  return {
    findings: [
      {
        severity: "error" as const,
        message: `${reads}${moves}${uncounted(silenced, reading.project)}`,
        file: first.reach.declaredIn,
        start: null,
        symbols: group.map(({ reach }) => reach.symbol).sort(),
        group: first.reach.declaredIn,
      },
    ],
    shapes: [
      apart ? ("keptApart" as const) : ("wholeFile" as const),
      ...(first.partwise ? (["partwise"] as const) : []),
      ...(silenced.length === 0 ? [] : (["silenced"] as const)),
    ],
  };
};

export interface PlacementRules {
  readonly zones: readonly ZoneDefinition[];
  readonly boundaries: readonly BoundaryRule[];
  readonly isolate: readonly IsolationRule[];
  readonly root: string;
}

export function colocationClaim(roleZones: readonly string[], rules: PlacementRules): Claim {
  const roles = new Set(roleZones);
  const named = rules.zones.filter((zone) => zone.shared === true);
  const shared = new Set(named.map((zone) => zone.name));
  const partOf = partReader(
    rules.isolate.map(({ siblings }) => siblings),
    rules.root,
  );
  const keptApartBy = apartReader(rules.isolate, rules.root);
  const refusedIn = refusalReader(rules.boundaries);
  const counted = rules.zones.map(({ name }) => name).filter((name) => !roles.has(name));
  const walledFrom = wallReader(rules.boundaries, counted);

  return {
    name: "no-value-is-declared-away-from-its-only-consumer",
    check: ({ project }) => {
      const unitOf: UnitOf = (declaredIn, reader) =>
        shared.has(project.zoneOf(declaredIn) ?? "") ? partOf(reader) : (project.zoneOf(reader) ?? "");
      const readBy = unitsReadingEach(project, roles, unitOf);
      const movable = reportedIn(project, { roles, shared, unitOf, walledFrom }).filter(
        ({ reach, owner }) => !refusedIn(owner, importsMovedWith(project, reach)),
      );
      const placed = byFile(movable).map(([file, group]) =>
        misplaced(group, readBy.get(file) ?? new Set(), { project, unitOf, keptApartBy, refusedIn }),
      );

      return {
        findings: placed.flatMap(({ findings }) => findings),
        guidance: placementGuidance(new Set(placed.flatMap(({ shapes }) => shapes))),
      };
    },
  };
}
