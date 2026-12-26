import { isAbsolute, join, relative } from "node:path";
import type { BoundaryRule } from "../claims/boundary.ts";
import type { IsolationRule } from "../claims/isolation/siblings.ts";
import type { ApiSurface } from "../claims/members/api-surface.ts";
import type { MemberGrants } from "../claims/members/grants.ts";
import type { DirectoryLimit } from "../claims/placement/directories.ts";
import type { SeamRule } from "../claims/seam.ts";
import type { Project } from "../project/model.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { exportedFilesIn } from "./exports.ts";
import { manifestIn, type Manifest } from "./manifest.ts";
import type { MemberConfig, ScopedRule } from "./model.ts";
import { scopedTo } from "./scoped.ts";

export interface Member {
  readonly name: string;
  readonly directory: string;
  readonly configPath: string;
  readonly config: MemberConfig;
}

const qualified = (member: Member, zone: string): string => `${member.name}/${zone}`;

const zonesOf = (member: Member): readonly ZoneDefinition[] =>
  member.config.zones.map((zone) => ({
    ...zone,
    name: qualified(member, zone.name),
    patterns: zone.patterns.map((pattern) => `${member.directory}/${pattern}`),
  }));

const depthOf = (member: Member): number => member.directory.split("/").length;

export const zonesInnermostFirst = (members: readonly Member[]): readonly ZoneDefinition[] =>
  [...members].sort((left, right) => depthOf(right) - depthOf(left)).flatMap(zonesOf);

export const boundariesOf = (members: readonly Member[]): readonly BoundaryRule[] =>
  members.flatMap((member) =>
    (member.config.boundaries ?? []).map((rule) => ({
      ...rule,
      from: qualified(member, rule.from),
      allow: rule.allow.map((zone) => qualified(member, zone)),
      governs: namesOf(member),
    })),
  );

export const apiSurfaces = (members: readonly Member[], root: string): readonly ApiSurface[] =>
  members.flatMap((member) => {
    if (member.config.doorsFromExports === true) return [];

    const directory = join(root, member.directory);
    const exported = exportedFilesIn(directory);
    if (exported === null) return [];

    const doors = member.config.zones
      .filter((zone) => zone.role === "api")
      .map((zone) => qualified(member, zone.name));
    if (doors.length === 0) return [];

    return [
      {
        manifest: join(directory, "package.json"),
        doors,
        exported: exported.files,
        complete: exported.complete,
      },
    ];
  });

const manifestsOf = (members: readonly Member[], root: string): Map<string, Manifest> =>
  new Map(
    members.flatMap((member) => {
      const manifest = manifestIn(join(root, member.directory));
      return manifest === null ? [] : [[member.name, manifest] as const];
    }),
  );

export const grantsOf = (members: readonly Member[], root: string): readonly MemberGrants[] => {
  const manifests = manifestsOf(members, root);
  const published = new Set(
    [...manifests.values()].flatMap((manifest) => (manifest.name === null ? [] : [manifest.name])),
  );

  return members.flatMap((member) => {
    const manifest = manifests.get(member.name);
    if (manifest === undefined) return [];

    const grants = (member.config.allow ?? []).flatMap((target) => {
      const dependency = manifests.get(target)?.name;
      return dependency === undefined || dependency === null ? [] : [{ member: target, dependency }];
    });

    return grants.length === 0
      ? []
      : [
          {
            configPath: member.configPath,
            dependsOn: manifest.dependencies.filter((name) => published.has(name)),
            grants,
          },
        ];
  });
};

export const isolateOf = (members: readonly Member[]): readonly IsolationRule[] =>
  members.flatMap((member) =>
    (member.config.isolate ?? []).map((rule) => ({
      ...rule,
      siblings: `${member.directory}/${rule.siblings}`,
      ...(rule.wiring === undefined
        ? {}
        : { wiring: rule.wiring.map((pattern) => `${member.directory}/${pattern}`) }),
    })),
  );

export const seamsOf = (members: readonly Member[]): readonly SeamRule[] =>
  members.flatMap((member) =>
    (member.config.seams ?? []).map((rule) => ({
      ...rule,
      generic: qualified(member, rule.generic),
      domain: rule.domain.map((zone) => qualified(member, zone)),
    })),
  );

const inside = (directory: string, path: string): boolean => {
  const step = relative(directory, path);
  return !step.startsWith("..") && !isAbsolute(step);
};

const holdsFor = (member: Member, members: readonly Member[], root: string): ((path: string) => boolean) => {
  const inner = members
    .filter((other) => other.directory.startsWith(`${member.directory}/`))
    .map((other) => join(root, other.directory));

  return (path) =>
    inside(join(root, member.directory), path) && !inner.some((directory) => inside(directory, path));
};

export const rulesOf = (members: readonly Member[], root: string): readonly ScopedRule[] =>
  members.flatMap((member) => {
    const holds = holdsFor(member, members, root);

    return (member.config.rules ?? []).map((rule) => ({
      ...rule,
      name: qualified(member, rule.name),
      check: (project: Project) => rule.check(scopedTo(project, { holds, prefix: `${member.name}/` })),
      covers: holds,
    }));
  });

const directoryLimitOf = (member: Member, members: readonly Member[], ofRoot: number): number | undefined => {
  const own = member.config.maxFilesPerDirectory;
  if (own !== undefined) return own;

  const liesInALimitedOne = members.some(
    (outer) =>
      outer.config.maxFilesPerDirectory !== undefined && member.directory.startsWith(`${outer.directory}/`),
  );
  return liesInALimitedOne ? ofRoot : undefined;
};

export const directoryLimitsOf = (
  members: readonly Member[],
  root: string,
  ofRoot: number = Number.POSITIVE_INFINITY,
): readonly DirectoryLimit[] =>
  members.flatMap((member) => {
    const max = directoryLimitOf(member, members, ofRoot);
    return max === undefined ? [] : [{ within: join(root, member.directory), max }];
  });

export const assertReachable = (members: readonly Member[]): void => {
  const declared = new Set(members.map((member) => member.name));

  for (const member of members) {
    for (const target of member.config.allow ?? []) {
      if (target === member.name) throw new Error(`${member.directory} lists itself in \`allow\``);
      if (!declared.has(target)) {
        throw new Error(`${member.directory} may reach ${target}, which is not a member`);
      }
    }
  }
};

export const namesOf = (member: Member): readonly string[] =>
  member.config.zones.map((zone) => qualified(member, zone.name));

export const doorsOf = (member: Member): readonly string[] => {
  const doors = member.config.zones.filter((zone) => zone.role === "api");
  return doors.length === 0 ? namesOf(member) : doors.map((zone) => qualified(member, zone.name));
};

const openIn = (member: Member, invited: boolean): readonly string[] => (invited ? doorsOf(member) : []);

const grantedTo = (member: Member, members: readonly Member[]): readonly string[] => {
  const invited = new Set(member.config.allow ?? []);
  return members
    .filter((other) => other.name !== member.name)
    .flatMap((other) => openIn(other, invited.has(other.name)));
};

export const reachRules = (members: readonly Member[]): readonly BoundaryRule[] =>
  members.flatMap((member) => {
    const allow = [...namesOf(member), ...grantedTo(member, members)];

    return zonesOf(member).map((zone) => ({
      from: zone.name,
      allow,
      anchor: "imported-module" as const,
    }));
  });

export const expanded = (
  rules: readonly BoundaryRule[],
  members: readonly Member[],
): readonly BoundaryRule[] => {
  const byName = new Map(members.map((member) => [member.name, member]));
  const namesIn = (zone: string, entering: boolean): readonly string[] => {
    const member = byName.get(zone);
    if (member === undefined) return [zone];
    return entering ? doorsOf(member) : namesOf(member);
  };

  return rules.flatMap((rule) => {
    const origin = byName.get(rule.from);
    const own = origin === undefined ? [] : namesOf(origin);
    const crossing = [rule.from, ...rule.allow].some((zone) => byName.has(zone));

    if (crossing && rule.anchor === "declaring-file") {
      throw new Error(
        `boundary rule from ${rule.from} names a member and asks for declaring-file anchoring, which no api zone can ever satisfy`,
      );
    }

    return namesIn(rule.from, false).map((from) => ({
      ...rule,
      from,
      allow: [...own, ...rule.allow.flatMap((zone) => namesIn(zone, true))],
      ...(crossing ? { anchor: "imported-module" as const } : {}),
    }));
  });
};
