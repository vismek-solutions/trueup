import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Sources } from "../evidence/results.ts";

const MAX_BUFFER = 256 * 1024 * 1024;

// a git hook sets these, and they would point git at another directory than the one asked about
const SET_BY_HOOKS = new Set(["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]);

// a deleted file is still listed until the deletion is staged, and a submodule is listed as a directory
const NOT_A_FILE = new Set(["ENOENT", "EISDIR"]);

const git = (directory: string, args: readonly string[]): string => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !SET_BY_HOOKS.has(name)));
  const ran = spawnSync("git", ["-C", directory, ...args], { encoding: "utf8", maxBuffer: MAX_BUFFER, env });
  if (ran.error !== undefined) throw new Error("trueup intents could not run git", { cause: ran.error });
  if (ran.status !== 0) throw new Error(`trueup intents reads the project through git: ${ran.stderr.trim()}`);
  return ran.stdout;
};

export const repositoryRoot = (directory: string): string =>
  git(directory, ["rev-parse", "--show-toplevel"]).trim();

export const fileAt = (path: string): Buffer | undefined => {
  try {
    return readFileSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && NOT_A_FILE.has(String(error.code))) return undefined;
    throw error;
  }
};

export const sourcesIn = (root: string): Sources => {
  const listed = git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  const hashes = listed.split("\0").flatMap((file): [string, string][] => {
    const content = file === "" ? undefined : fileAt(join(root, file));
    return content === undefined ? [] : [[file, createHash("sha256").update(content).digest("hex")]];
  });
  return Object.fromEntries(hashes);
};
