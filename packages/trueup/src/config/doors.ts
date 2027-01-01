import type { BoundaryRule, RefusalNotes } from "../claims/boundary.ts";
import { doorsOf, grantsIn, namesOf, qualified, type Member } from "./members.ts";

export const listed = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const assertZonesDeclared = (member: Member): void => {
  const zones = member.config.zones.map((zone) => zone.name);

  for (const { target, opensTo } of grantsIn(member)) {
    const unknown = opensTo === "every zone" ? [] : opensTo.filter((zone) => !zones.includes(zone));
    if (unknown.length > 0) {
      throw new Error(
        `${member.directory} opens ${target} to ${listed(unknown)}, but its own zones are ${listed(zones)}`,
      );
    }
  }
};

const assertOpenedOnce = (member: Member): void => {
  const grants = grantsIn(member);

  for (const { target, opensTo } of grants) {
    if (opensTo !== "every zone" && grants.filter((grant) => grant.target === target).length > 1) {
      throw new Error(
        `${member.directory} lists ${target} more than once in \`allow\`. Keep one entry and name every zone in it`,
      );
    }
  }
};

export const assertReachable = (members: readonly Member[]): void => {
  const declared = new Set(members.map((member) => member.name));

  for (const member of members) {
    for (const { target } of grantsIn(member)) {
      if (target === member.name) throw new Error(`${member.directory} lists itself in \`allow\``);
      if (!declared.has(target)) {
        throw new Error(`${member.directory} may reach ${target}, which is not a member`);
      }
    }
    assertZonesDeclared(member);
    assertOpenedOnce(member);
  }
};

const openedTo = (zone: string, member: Member, members: readonly Member[]): readonly string[] => {
  const invited = new Set(
    grantsIn(member)
      .filter(({ opensTo }) => opensTo === "every zone" || opensTo.includes(zone))
      .map(({ target }) => target),
  );
  return members.filter((other) => invited.has(other.name)).flatMap(doorsOf);
};

export const reachRules = (members: readonly Member[]): readonly BoundaryRule[] =>
  members.flatMap((member) =>
    member.config.zones.map(({ name }) => ({
      from: qualified(member, name),
      allow: [...namesOf(member), ...openedTo(name, member, members)],
      anchor: "imported-module" as const,
    })),
  );

export const doorNotes = (members: readonly Member[]): RefusalNotes => {
  const owners = new Map(
    members.flatMap((member) => namesOf(member).map((zone) => [zone, member] as const)),
  );

  return (refused) => {
    const closed = new Map<Member, Set<string>>();

    for (const { from, to } of refused) {
      const owner = owners.get(to);
      if (owner === undefined || owner === owners.get(from) || doorsOf(owner).includes(to)) continue;
      closed.set(owner, (closed.get(owner) ?? new Set<string>()).add(to));
    }

    return [...closed].map(
      ([owner, zones]) =>
        `${owner.name} has an api zone, so every other package reaches it through ${listed(doorsOf(owner))} and nowhere else. That closes ${listed([...zones].sort())}.`,
    );
  };
};
