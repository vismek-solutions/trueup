import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import picomatch from "picomatch";
import { toPosix } from "../paths/posix.ts";
import { RULEBOOK } from "../paths/rulebook.ts";

const SKIPPED = new Set([".git", "node_modules", "dist", "build", "out", "coverage"]);

// a mark in front of a bracket opens a group, as in !(old), and is no exclusion
const EXCLUSION = /^!(?!\()/;

export const rulebookPathsIn = (directory: string): readonly string[] =>
  RULEBOOK.names.map((name) => join(directory, name));

export const configIn = (directory: string): string | null =>
  rulebookPathsIn(directory).find((candidate) => existsSync(candidate)) ?? null;

export const isExclusion = (pattern: string): boolean => EXCLUSION.test(pattern);

export interface NamedFolders {
  readonly depth: number;
  readonly matches: (place: string) => boolean;
}

export const foldersNamedBy = (patterns: readonly string[]): NamedFolders => {
  const folders = patterns.map((pattern) => pattern.replace(/\/$/, ""));
  const included = folders.filter((folder) => !isExclusion(folder));
  const excluded = folders.filter(isExclusion).map((folder) => folder.slice(1));

  return {
    depth: Math.max(0, ...included.map((folder) => folder.split("/").length)),
    matches: picomatch(included, { ignore: excluded }),
  };
};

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

const memberMatcher = (root: string, { depth, matches }: NamedFolders): ((directory: string) => boolean) => {
  return (directory) => {
    const place = toPosix(relative(root, directory));
    const segments = place.split("/");
    return segments.length <= depth && !segments.some((name) => SKIPPED.has(name)) && matches(place);
  };
};

export interface Membership {
  /** Whether a directory is the root or a package of it. */
  readonly holds: (directory: string) => boolean;
  /** Whether the root reads this rulebook, or would read it once it is written. */
  readonly owns: (path: string) => boolean;
}

export const membershipIn = (root: string, patterns: readonly string[]): Membership => {
  const isMember = memberMatcher(root, foldersNamedBy(patterns));
  const holds = (directory: string): boolean => directory === root || isMember(directory);

  return { holds, owns: (path) => RULEBOOK.isNamedBy(path) && holds(dirname(path)) };
};

export const memberDirectories = (root: string, patterns: readonly string[]): readonly string[] => {
  const folders = foldersNamedBy(patterns);
  return directoriesUnder(root, folders.depth).filter(memberMatcher(root, folders)).sort();
};
