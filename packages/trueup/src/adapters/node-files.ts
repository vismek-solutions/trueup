import { readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import picomatch from "picomatch";
import { checkoutAt } from "../paths/checkout.ts";
import { toPosix } from "../paths/posix.ts";
import { CACHE_DIRECTORY } from "./parse/facts-cache.ts";

export const namedAsset = (root: string, patterns: readonly string[]): ((path: string) => boolean) => {
  if (patterns.length === 0) return () => false;

  const isMatch = picomatch([...patterns], { dot: true });
  return (path) => isMatch(toPosix(relative(root, path)));
};

export const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

export const IGNORED_DIRECTORIES = [
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".turbo",
  CACHE_DIRECTORY,
];

export interface FileSearch {
  readonly roots: readonly string[];
  readonly ignoreDirectories?: readonly string[] | undefined;
  readonly wanted: (path: string) => boolean;
}

export const filesUnder = ({ roots, ignoreDirectories = IGNORED_DIRECTORIES, wanted }: FileSearch): string[] => {
  const skipped = new Set(ignoreDirectories);
  const found: string[] = [];

  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        // a worktree is a second copy of the same files, with a check of its own
        if (!skipped.has(entry.name) && checkoutAt(path) !== "worktree") walk(path);
        continue;
      }
      if (entry.isFile() && wanted(path)) found.push(path);
    }
  };

  for (const root of roots) walk(root);
  return found;
};

const listed = (paths: Iterable<string>): string[] => [...new Set(paths)].sort();

export interface DiscoverFilesOptions {
  readonly roots: readonly string[];
  readonly extensions?: readonly string[] | undefined;
  readonly ignoreDirectories?: readonly string[] | undefined;
  readonly ignoreFiles?: readonly string[] | undefined;
}

function discoverFiles(
  { roots, extensions = SOURCE_EXTENSIONS, ignoreDirectories, ignoreFiles = [] }: DiscoverFilesOptions,
  proposed: Iterable<string> = [],
): string[] {
  const allowed = new Set(extensions);
  const excluded = new Set(ignoreFiles);
  const found = filesUnder({ roots, ignoreDirectories, wanted: (path) => allowed.has(extname(path)) });

  return listed([...found, ...proposed].filter((path) => !excluded.has(path)));
}

interface DiscoverAssetsOptions {
  readonly root: string;
  readonly roots: readonly string[];
  readonly patterns: readonly string[];
  readonly ignoreDirectories?: readonly string[] | undefined;
}

function discoverAssets(
  { root, roots, patterns, ignoreDirectories }: DiscoverAssetsOptions,
  proposed: Iterable<string> = [],
): string[] {
  if (patterns.length === 0) return [];

  const wanted = namedAsset(root, patterns);
  return listed([...filesUnder({ roots, ignoreDirectories, wanted }), ...[...proposed].filter(wanted)]);
}

export const readSource = (path: string): string => readFileSync(path, "utf8");

export const sourceOrNull = (path: string): string | null => {
  try {
    return readSource(path);
  } catch {
    return null;
  }
};

export type Overlaid = ReadonlyMap<string, string>;

const NOTHING_OVERLAID: Overlaid = new Map();

export const readSources = (
  options: DiscoverFilesOptions,
  overlaid: Overlaid = NOTHING_OVERLAID,
  proposed: Iterable<string> = overlaid.keys(),
): Map<string, string> =>
  new Map(discoverFiles(options, proposed).map((path) => [path, overlaid.get(path) ?? readSource(path)]));

export interface ReadSetsOptions extends DiscoverFilesOptions {
  readonly root: string;
  readonly assets?: readonly string[] | undefined;
}

export interface FileSets {
  readonly sources: Map<string, string>;
  readonly assets: Map<string, string>;
}

export function readSets(options: ReadSetsOptions, overlaid: Overlaid = NOTHING_OVERLAID): FileSets {
  const { root, assets: patterns = [], ...discovery } = options;
  const asset = namedAsset(root, patterns);
  // an overlaid path joins the analysis whatever its extension, so the patterns decide which set it joins
  const sources = readSources(
    discovery,
    overlaid,
    [...overlaid.keys()].filter((path) => !asset(path)),
  );
  const found = discoverAssets(
    { root, roots: discovery.roots, patterns, ignoreDirectories: discovery.ignoreDirectories },
    overlaid.keys(),
  );

  return {
    sources,
    assets: new Map(found.map((path) => [path, overlaid.get(path) ?? readSource(path)])),
  };
}
