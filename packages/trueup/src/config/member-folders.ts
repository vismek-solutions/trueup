import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import picomatch from "picomatch";
import { toPosix } from "../paths/posix.ts";
import { RULEBOOK } from "../paths/rulebook.ts";

const SKIPPED = new Set([".git", "node_modules", "dist", "build", "out", "coverage"]);

export const rulebookPathsIn = (directory: string): readonly string[] =>
  RULEBOOK.names.map((name) => join(directory, name));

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

const memberMatcher = (root: string, patterns: readonly string[]): ((directory: string) => boolean) => {
  const matches = picomatch([...patterns]);
  const depth = depthOf(patterns);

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
  const isMember = memberMatcher(root, patterns);
  const holds = (directory: string): boolean => directory === root || isMember(directory);

  return { holds, owns: (path) => RULEBOOK.isNamedBy(path) && holds(dirname(path)) };
};

export const memberDirectories = (root: string, patterns: readonly string[]): readonly string[] =>
  directoriesUnder(root, depthOf(patterns)).filter(memberMatcher(root, patterns)).sort();
