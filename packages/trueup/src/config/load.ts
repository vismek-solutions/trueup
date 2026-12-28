import { statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkoutAt } from "../paths/checkout.ts";
import { toPosix } from "../paths/posix.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { doorNotes, listed } from "./doors.ts";
import { withDerivedDoors } from "./exports.ts";
import { named, strayKeysIn, type ConfigKind } from "./keys.ts";
import { configIn, memberDirectories, type Membership, membershipIn } from "./member-folders.ts";
import {
  apiSurfaces,
  assertReachable,
  boundariesOf,
  directoryLimitsOf,
  expanded,
  grantsOf,
  isolateOf,
  reachRules,
  rulesOf,
  seamsOf,
  zonesInnermostFirst,
  type Member,
} from "./members.ts";
import type { ArchitectureConfig, MemberConfig, ResolvedConfig } from "./model.ts";
import { negatedIn } from "./negated.ts";
import { allowEmittedSpecifiers } from "./specifiers.ts";

export interface LoadedConfig {
  readonly config: ResolvedConfig;
  readonly path: string;
  readonly root: string;
  readonly memberConfigs: readonly string[];
  readonly owns: Membership["owns"];
}

export function* upwardsFrom(from: string): Generator<string> {
  let directory = resolve(from);
  for (;;) {
    yield directory;
    const parent = dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}

const endsCheckout = (directory: string): boolean => {
  const kind = checkoutAt(directory);
  return kind === "repository" || kind === "worktree";
};

export const rulebooksInCheckoutAbove = (from: string): string[] => {
  const found: string[] = [];
  for (const directory of upwardsFrom(from)) {
    const candidate = configIn(directory);
    if (candidate !== null) found.push(candidate);
    if (found.length > 0 && endsCheckout(directory)) break;
  }
  return found;
};

export const messageOf = (failure: unknown): string =>
  failure instanceof Error ? failure.message : String(failure);

const importedFrom = async (path: string): Promise<unknown> => {
  allowEmittedSpecifiers();
  try {
    return await import(pathToFileURL(path).href);
  } catch (failure) {
    throw new Error(`${path} could not be read: ${messageOf(failure)}`, { cause: failure });
  }
};

const exportedFrom = async (path: string, kind: ConfigKind): Promise<object> => {
  const imported = await importedFrom(path);
  const config = (imported as { default?: unknown }).default;

  if (config === null || typeof config !== "object") {
    throw new Error(`${path} has no default-exported configuration object`);
  }

  const stray = strayKeysIn(config, kind);
  if (stray !== null) throw new Error(`${path} ${stray}`);

  return config;
};

const declaresZones = (config: object): boolean => {
  const { zones } = config as MemberConfig;
  return Array.isArray(zones) && zones.length > 0;
};

const assertNoneNegated = (path: string, config: ArchitectureConfig): void => {
  const negated = negatedIn(config);
  if (negated.length > 0) throw new Error(negated.map((said) => `${path} ${said}`).join("\n"));
};

type MemberNames = Readonly<Record<string, string>>;

const folderOf = (root: string, directory: string): string => toPosix(relative(root, directory));

const memberAt = async (root: string, directory: string, names: MemberNames): Promise<Member> => {
  const relativePath = folderOf(root, directory);
  const configPath = configIn(directory);
  if (configPath === null) {
    throw new Error(`${relativePath} matches a \`members\` pattern but holds no configuration file`);
  }

  const config = await exportedFrom(configPath, "member");
  if (!declaresZones(config)) throw new Error(`${configPath} declares no zones`);

  assertNoneNegated(configPath, { isolate: (config as MemberConfig).isolate });

  return {
    name: names[relativePath] ?? relativePath.slice(relativePath.lastIndexOf("/") + 1),
    directory: relativePath,
    configPath,
    config: withDerivedDoors(config as MemberConfig, directory),
  };
};

const assertClaimedOnce = (members: readonly Member[], zones: readonly ZoneDefinition[]): void => {
  const names = new Set([...members, ...zones].map(({ name }) => name));

  const clashes = [...names].flatMap((name) => {
    const holders = members.filter((member) => member.name === name).map((member) => `the member ${member.directory}`);
    const own = zones.filter((zone) => zone.name === name).length;
    if (holders.length + own < 2) return [];

    const claimants = [...holders, ...(own === 0 ? [] : [own === 1 ? "a zone" : `${own} zones`])];
    const remedy = holders.length === 0 ? "" : " Give a member another name under `memberNames` in the root configuration.";
    return [`${name} is claimed more than once, by ${listed(claimants)}.${remedy}`];
  });

  if (clashes.length > 0) throw new Error(clashes.join("\n"));
};

const withMembers = (
  config: ArchitectureConfig,
  members: readonly Member[],
  root: string,
): ResolvedConfig => {
  const own = config.zones ?? [];
  assertClaimedOnce(members, own);
  assertReachable(members);

  return {
    ...config,
    zones: [...zonesInnermostFirst(members), ...own],
    assets: [...(config.assets ?? []), ...(config.text?.files ?? [])],
    boundaries: [
      ...boundariesOf(members),
      ...reachRules(members),
      ...expanded(config.boundaries ?? [], members),
    ],
    seams: [...seamsOf(members), ...(config.seams ?? [])],
    isolate: [...isolateOf(members), ...(config.isolate ?? [])],
    rules: [...rulesOf(members, root), ...(config.rules ?? []).map((rule) => ({ ...rule, covers: () => true }))],
    directoryLimits: directoryLimitsOf(members, root, config.maxFilesPerDirectory),
    apiSurfaces: apiSurfaces(members, root),
    grants: grantsOf(members, root),
    doorNotes: doorNotes(members),
    memberFolders: members,
  };
};

const misnamedIn = (names: MemberNames, folders: readonly string[]): readonly string[] =>
  Object.entries(names).flatMap(([folder, name]) => {
    if (!folders.includes(folder)) {
      return [
        `\`memberNames\` gives a name to ${folder}, which is not a member.` +
          " Write the folder from the root down, as in `packages/admin/app`.",
      ];
    }
    return name === "" || name.includes("/")
      ? [`\`memberNames\` gives ${folder} the name "${name}". A name has at least one character and no slash.`]
      : [];
  });

const membersUnder = async (
  root: string,
  { members: patterns = [], memberNames = {} }: ArchitectureConfig,
): Promise<Member[]> => {
  const directories = memberDirectories(root, patterns);
  const settled = await Promise.allSettled(directories.map((directory) => memberAt(root, directory, memberNames)));

  const refused = [
    ...misnamedIn(
      memberNames,
      directories.map((directory) => folderOf(root, directory)),
    ),
    ...settled.filter((outcome) => outcome.status === "rejected").map((outcome) => messageOf(outcome.reason)),
  ];
  if (refused.length > 0) throw new Error(refused.join("\n"));

  return settled.filter((outcome) => outcome.status === "fulfilled").map((outcome) => outcome.value);
};

export const rootConfigAt = async (path: string): Promise<ArchitectureConfig> => {
  const exported = await exportedFrom(path, "root");
  const config = exported as ArchitectureConfig;

  if ((config.members ?? []).length === 0 && !declaresZones(exported)) throw new Error(`${path} declares no zones`);

  assertNoneNegated(path, config);
  return config;
};

const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

const assertFoldersExist = (path: string, include: readonly string[]): void => {
  const missing = include.filter((entry) => !isFolder(resolve(dirname(path), entry)));
  if (missing.length === 0) return;

  throw new Error(
    `${path} lists ${named(missing)} in include, but no such folder exists.` +
      " Write each folder from the root down and without a pattern, as in `packages/app`.",
  );
};

export async function loadConfig(path: string): Promise<LoadedConfig> {
  const config = await rootConfigAt(path);
  const root = dirname(path);
  assertFoldersExist(path, config.include ?? []);
  const members = await membersUnder(root, config);

  return {
    config: withMembers(config, members, root),
    path,
    root,
    memberConfigs: members.map((member) => member.configPath),
    owns: membershipIn(root, config.members ?? []).owns,
  };
}

export const resolveInclude = (root: string, include: readonly string[] | undefined): readonly string[] =>
  include === undefined || include.length === 0
    ? [root]
    : include.map((entry) => (isAbsolute(entry) ? entry : join(root, entry)));
