import type { Project, ResolvedImport } from "../../project/model.ts";
import type { Reported } from "./consumer.ts";
import {
  type Counted,
  type UnitOf,
  alsoReadAtHome,
  countedIn,
  keyOf,
  keysReadInFileBy,
  zonesReadByOne,
} from "./reach.ts";
import { type RefusedIn, type WalledFrom, importsMovedWith } from "./walls.ts";

export interface Counting {
  readonly roles: ReadonlySet<string>;
  readonly shared: ReadonlySet<string>;
  readonly unitOf: UnitOf;
  readonly walledFrom: WalledFrom;
  readonly refusedIn: RefusedIn;
}

export interface Move extends Reported {
  readonly moved: readonly ResolvedImport[];
}

const readByOneIn = (
  project: Project,
  counted: readonly Counted[],
  { roles, shared, walledFrom }: Counting,
): readonly Reported[] => {
  const home = alsoReadAtHome(project);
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

    const atHome = home.has(keyOf(reach));
    if (partwise && atHome) return [];

    const silenced = [...reach.zones].filter((zone) => roles.has(zone)).sort();
    return [{ reach, owner: only, unit, partwise, atHome, silenced }];
  });
};

export const movesIn = (project: Project, counting: Counting): readonly Move[] => {
  const { roles, shared, unitOf, refusedIn } = counting;
  const counted = countedIn(project, roles, unitOf);
  const moves = readByOneIn(project, counted, counting)
    .map((entry) => ({ ...entry, moved: importsMovedWith(project, entry.reach) }))
    .filter(({ owner, moved }) => !refusedIn(owner, moved));

  const moving = new Set(moves.map(({ reach }) => reach));
  const staying = counted
    .map(({ reach }) => reach)
    .filter((reach) => shared.has(reach.declaredZone) && !moving.has(reach));
  const held = keysReadInFileBy(project, staying);

  return moves.filter(({ partwise, reach }) => !partwise || !held.has(keyOf(reach)));
};
