import { existsSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import picomatch from "picomatch";
import { toPosix } from "../paths/posix.ts";

const CONFIG_NAMES = ["trueup.config.ts", "trueup.config.js", "trueup.config.mjs"];

const SKIPPED = new Set([".git", "node_modules", "dist", "build", "out", "coverage"]);

// macOS and Windows open a rulebook by its name in any letter case
export const namesRulebook = (path: string): boolean => CONFIG_NAMES.includes(basename(path).toLowerCase());

export const rulebookPathsIn = (directory: string): readonly string[] =>
  CONFIG_NAMES.map((name) => join(directory, name));

export const configIn = (directory: string): string | null =>
  rulebookPathsIn(directory).find((candidate) => existsSync(candidate)) ?? null;

const depthOf = (patterns: readonly string[]): number =>
  Math.max(0, ...patterns.map((pattern) => pattern.split("/").length));

const directoriesUnder = (root: string, depth: number): string[] => {
  const found: string[] = [];

  const walk = (directory: string, left: number): void => {
    if (left === 0) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || SKIPPED.has(entry.name)) continue;
      const path = join(directory, entry.name);
      found.push(path);
      walk(path, left - 1);
    }
  };

  walk(root, depth);
  return found;
};

export const memberMatcher = (
  root: string,
  patterns: readonly string[],
): ((directory: string) => boolean) => {
  const matches = picomatch([...patterns]);
  const depth = depthOf(patterns);

  return (directory) => {
    const place = toPosix(relative(root, directory));
    const segments = place.split("/");
    return segments.length <= depth && !segments.some((name) => SKIPPED.has(name)) && matches(place);
  };
};

export const memberDirectories = (root: string, patterns: readonly string[]): readonly string[] =>
  directoriesUnder(root, depthOf(patterns)).filter(memberMatcher(root, patterns)).sort();
