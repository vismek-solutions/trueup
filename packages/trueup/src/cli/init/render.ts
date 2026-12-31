import { CONFIG_FORMAT, type WrittenMember, type WrittenRoot } from "@vismek-solutions/trueup-schema";

export type Zones = WrittenMember["zones"];
export type Runner = NonNullable<WrittenRoot["runners"]>[number];

interface RunnerRecipe {
  readonly dependency: string;
  readonly over: (scoped: readonly string[]) => Runner;
}

const RUNNERS: readonly RunnerRecipe[] = [
  { dependency: "@biomejs/biome", over: (paths) => ({ use: "biome", ...filled({ paths }) }) },
  { dependency: "eslint", over: (patterns) => ({ use: "eslint", ...filled({ patterns }) }) },
  { dependency: "fallow", over: () => ({ use: "fallow" }) },
  { dependency: "oxlint", over: (paths) => ({ use: "oxlint", ...filled({ paths }) }) },
];

const filled = <Lists extends Readonly<Record<string, readonly unknown[]>>>(lists: Lists): Partial<Lists> =>
  Object.fromEntries(Object.entries(lists).filter(([, entries]) => entries.length > 0)) as Partial<Lists>;

export const runnersFor = (dependencies: readonly string[], scoped: readonly string[]): readonly Runner[] =>
  RUNNERS.filter(({ dependency }) => dependencies.includes(dependency)).map(({ over }) => over(scoped));

export interface Renamed {
  readonly folder: string;
  readonly name: string;
}

export interface RootInput {
  readonly members: readonly string[];
  readonly renamed: readonly Renamed[];
  readonly zones: Zones;
  readonly runners: readonly Runner[];
}

const namesOf = (renamed: readonly Renamed[]): Pick<WrittenRoot, "memberNames"> =>
  renamed.length === 0
    ? {}
    : { memberNames: Object.fromEntries(renamed.map(({ folder, name }) => [folder, name])) };

export const renderRoot = ({ members, renamed, zones, runners }: RootInput): string =>
  CONFIG_FORMAT.textOf({
    ...filled({ members }),
    ...namesOf(renamed),
    ...filled({ zones, runners }),
  } satisfies WrittenRoot);

export const renderMember = (zones: Zones, allow: readonly string[]): string =>
  CONFIG_FORMAT.textOf({ ...filled({ allow }), zones } satisfies WrittenMember);
