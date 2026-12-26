import type { ZoneLine } from "./zones.ts";

interface RunnerRecipe {
  readonly dependency: string;
  readonly call: string;
  readonly scope?: "paths" | "patterns";
}

const RUNNERS: readonly RunnerRecipe[] = [
  { dependency: "@biomejs/biome", call: "biomeRunner", scope: "paths" },
  { dependency: "eslint", call: "eslintRunner", scope: "patterns" },
  { dependency: "fallow", call: "fallowRunner" },
  { dependency: "oxlint", call: "oxlintRunner", scope: "paths" },
];

const callOf = ({ call, scope }: RunnerRecipe, scoped: readonly string[]): string =>
  scope === undefined || scoped.length === 0 ? `${call}()` : `${call}({ ${scope}: [${list(scoped)}] })`;

export const runnersFor = (dependencies: readonly string[], scoped: readonly string[]): readonly string[] =>
  RUNNERS.filter((recipe) => dependencies.includes(recipe.dependency)).map((recipe) =>
    callOf(recipe, scoped),
  );

export const runnerName = (call: string): string => call.slice(0, call.indexOf("("));

const block = (key: string, entries: readonly string[]): readonly string[] =>
  entries.length === 0 ? [] : [`  ${key}: [`, ...entries.map((entry) => `    ${entry},`), "  ],"];

const list = (values: readonly string[]): string => values.map((value) => `"${value}"`).join(", ");

const file = (imported: readonly string[], body: readonly string[], define: string): string =>
  [
    `import { ${imported.join(", ")} } from "@vismek-solutions/trueup";`,
    "",
    `export default ${define}({`,
    ...body,
    "});",
    "",
  ].join("\n");

export interface Renamed {
  readonly folder: string;
  readonly name: string;
}

export interface RootInput {
  readonly members: readonly string[];
  readonly renamed: readonly Renamed[];
  readonly zones: readonly ZoneLine[];
  readonly runners: readonly string[];
}

const memberNames = (renamed: readonly Renamed[]): readonly string[] =>
  renamed.length === 0
    ? []
    : ["  memberNames: {", ...renamed.map(({ folder, name }) => `    "${folder}": "${name}",`), "  },"];

export const renderRoot = ({ members, renamed, zones, runners }: RootInput): string =>
  file(
    ["defineConfig", ...runners.map(runnerName)],
    [
      ...(members.length === 0 ? [] : [`  members: [${list(members)}],`]),
      ...memberNames(renamed),
      ...block(
        "zones",
        zones.map((zone) => zone.declaration),
      ),
      ...block("runners", runners),
    ],
    "defineConfig",
  );

export const renderMember = (zones: readonly ZoneLine[], allow: readonly string[]): string =>
  file(
    ["defineMember"],
    [
      ...(allow.length === 0 ? [] : [`  allow: [${list(allow)}],`]),
      ...block(
        "zones",
        zones.map((zone) => zone.declaration),
      ),
    ],
    "defineMember",
  );
