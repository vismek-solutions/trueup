import { dirname } from "node:path";
import { filesUnder, readSets, readSources, type DiscoverFilesOptions } from "../adapters/node-files.ts";
import { parseEach, parseModule } from "../adapters/parse/oxc-parse.ts";
import { readProse } from "../adapters/text/prose.ts";
import { createResolver } from "../adapters/oxc-resolve.ts";
import { configIn } from "../config/member-folders.ts";
import { isWritten } from "../config/written/read.ts";
import { buildSymbolGraph } from "../graph/build.ts";
import type { SymbolGraph } from "../graph/model.ts";
import { buildLexicon } from "../lexicon/build.ts";
import type { ModuleRecord, ParseModule, ParseSources } from "../ports/module-record.ts";
import { buildProject } from "../project/build.ts";
import type { Project } from "../project/model.ts";
import { assignZones } from "../zones/assign.ts";
import type { ZoneDefinition } from "../zones/model.ts";

export type Overlay = ReadonlyMap<string, string>;

const parseAll = (sources: ReadonlyMap<string, string>, parse: ParseModule): ModuleRecord[] =>
  [...sources].map(([path, text]) => parse(path, text));

export interface AnalyzeOptions extends DiscoverFilesOptions {
  readonly externals?: readonly string[] | undefined;
}

export function analyze(options: AnalyzeOptions): SymbolGraph {
  return buildSymbolGraph({
    modules: parseAll(readSources(options), parseModule),
    resolve: createResolver({ externals: options.externals }),
  });
}

export interface InspectOptions {
  readonly root: string;
  readonly roots?: readonly string[] | undefined;
  readonly zones: readonly ZoneDefinition[];
  readonly extensions?: readonly string[] | undefined;
  readonly externals?: readonly string[] | undefined;
  readonly ignoreDirectories?: readonly string[] | undefined;
  readonly ignoreFiles?: readonly string[] | undefined;
  readonly assets?: readonly string[] | undefined;
  readonly overlay?: Overlay | undefined;
  readonly parseSources?: ParseSources | undefined;
}

type Searched = Pick<DiscoverFilesOptions, "roots" | "ignoreDirectories" | "ignoreFiles">;

/** Every `trueup.yaml` that no rulebook reads. It is no source file, so the analysis alone would never meet it. */
const unreadRulebooksIn = ({ roots, ignoreDirectories, ignoreFiles = [] }: Searched): readonly string[] =>
  filesUnder({
    roots,
    ignoreDirectories,
    wanted: (path) => isWritten(path) && !ignoreFiles.includes(path) && configIn(dirname(path)) === path,
  });

export const analyseProject = (options: InspectOptions) => {
  const { root, roots, zones, extensions, externals, ignoreDirectories, ignoreFiles, overlay } = options;
  const { parseSources = parseEach } = options;
  const roughly = { roots: roots ?? [root], extensions, ignoreDirectories, ignoreFiles };
  // an asset is never parsed, never in the graph and never zoned, so a stylesheet owes no zone
  const { sources, assets } = readSets({ root, ...roughly, assets: options.assets }, overlay);
  const facts = parseSources(sources);
  const modules = [...facts.values()].map((parsed) => parsed.record);
  const resolve = createResolver({ externals, proposed: overlay?.keys() });
  const graph = buildSymbolGraph({ modules, resolve });
  const assignment = assignZones({ root, files: [...graph.files], zones });
  const lexicon = buildLexicon({ facts, sources, readProse });
  const unread = assignZones({ root, files: unreadRulebooksIn(roughly), zones }).unclassified;

  return {
    graph,
    zones: { ...assignment, unclassified: [...assignment.unclassified, ...unread] },
    lexicon,
    project: buildProject({ root, graph, zones: assignment, lexicon, sources, assets }),
  };
};

export const inspect = (options: InspectOptions): Project => analyseProject(options).project;
