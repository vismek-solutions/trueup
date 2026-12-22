import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import picomatch from "picomatch";
import { toPosix } from "../paths/posix.ts";

const CONFIG_NAMES = ["trueup.config.ts", "trueup.config.js", "trueup.config.mjs"];

const SKIPPED = new Set([".git", "node_modules", "dist", "build", "out", "coverage"]);

export const configIn = (directory: string): string | null => {
  for (const name of CONFIG_NAMES) {
    const candidate = join(directory, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
};

const depthOf = (patterns: readonly string[]): number =>
  Math.max(...patterns.map((pattern) => pattern.split("/").length));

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

export const memberDirectories = (root: string, patterns: readonly string[]): readonly string[] => {
  const matches = picomatch([...patterns]);
  return directoriesUnder(root, depthOf(patterns))
    .filter((directory) => matches(toPosix(relative(root, directory))))
    .sort();
};
