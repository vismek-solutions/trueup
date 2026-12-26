import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";

export interface Checkout {
  readonly root: string;
  readonly path: string;
}

const WORKTREE = "worktree ";

const realPathOf = (path: string): string => {
  try {
    // only the native call returns the letter case the disk holds
    return realpathSync.native(path);
  } catch {
    const parent = dirname(path);
    return parent === path ? path : join(realPathOf(parent), basename(path));
  }
};

export const within = (directory: string, path: string): boolean =>
  path === directory || path.startsWith(`${directory}${sep}`);

const worktreesOf = (root: string): string[] => {
  const listed = spawnSync("git", ["-C", root, "worktree", "list", "--porcelain"], { encoding: "utf8" });
  if (listed.status !== 0 || typeof listed.stdout !== "string") return [];

  return listed.stdout
    .split("\n")
    .filter((line) => line.startsWith(WORKTREE))
    .map((line) => realPathOf(line.slice(WORKTREE.length)));
};

const deepestHolding = (worktrees: readonly string[], path: string): string | undefined =>
  worktrees.filter((worktree) => within(worktree, path)).sort((a, b) => b.length - a.length)[0];

const counterpartOf = (realFolder: string, realPath: string): string => {
  const worktrees = worktreesOf(realFolder);
  const here = deepestHolding(worktrees, realFolder);
  const there = deepestHolding(worktrees, realPath);

  if (here === undefined || there === undefined || there === here) return realFolder;
  return join(there, relative(here, realFolder));
};

export function checkoutHolding(root: string, path: string): Checkout | null {
  const realRoot = realPathOf(root);
  const realPath = realPathOf(path);

  const counterpart = counterpartOf(realRoot, realPath);
  if (counterpart !== realRoot) return { root: counterpart, path: realPath };

  return within(realRoot, realPath) ? { root, path: join(root, relative(realRoot, realPath)) } : null;
}

export const sitsAbove = (path: string, folder: string): boolean => {
  const realPath = realPathOf(path);
  return within(dirname(realPath), counterpartOf(realPathOf(folder), realPath));
};
