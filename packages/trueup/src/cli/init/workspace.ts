import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { filesUnder } from "../../adapters/node-files.ts";
import { manifestIn } from "../../config/manifest.ts";
import { foldersNamedBy, isExclusion } from "../../config/member-folders.ts";
import { toPosix } from "../../paths/posix.ts";

const WORKSPACE_FILES = ["pnpm-workspace.yaml", "pnpm-workspace.yml"];

const PACKAGES_KEY = /^packages:\s*(?:\s#.*)?$/;

const SEQUENCE = /^\s*-\s*(".*?"|'.*?'|.+?)\s*(?:\s#.*)?$/;

const unquoted = (value: string): string => value.replace(/^["']|["']$/g, "");

const packagesIn = (text: string): readonly string[] => {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => PACKAGES_KEY.test(line));
  if (start === -1) return [];

  const globs: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const entry = SEQUENCE.exec(line);
    if (entry?.[1] === undefined) break;
    globs.push(unquoted(entry[1]));
  }
  return globs;
};

const declaredIn = (value: unknown): readonly string[] => {
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === "string");
  if (value === null || typeof value !== "object") return [];
  return declaredIn((value as { packages?: unknown }).packages);
};

export const workspaceGlobsIn = (root: string): readonly string[] => {
  for (const name of WORKSPACE_FILES) {
    const path = join(root, name);
    if (existsSync(path)) return packagesIn(readFileSync(path, "utf8"));
  }

  const manifest = manifestIn(root);
  return manifest === null ? [] : declaredIn(manifest.workspaces);
};

const packageFoldersIn = (root: string): readonly string[] =>
  filesUnder({ roots: [root], wanted: (path) => basename(path) === "package.json" })
    .map((path) => toPosix(relative(root, dirname(path))))
    .sort();

const reachesEveryDepth = (glob: string): boolean => !isExclusion(glob) && glob.includes("**");

export const membersFrom = (root: string, globs: readonly string[]): readonly string[] => {
  const kept = globs.filter((glob) => !reachesEveryDepth(glob));
  if (kept.length === globs.length) return globs;

  const listed = foldersNamedBy(globs);
  const covered = foldersNamedBy(kept);
  const found = packageFoldersIn(root).filter((folder) => listed.matches(folder) && !covered.matches(folder));

  const foundBy = (glob: string): readonly string[] => {
    const { matches } = foldersNamedBy([glob]);
    return found.filter((folder) => matches(folder));
  };

  return [...new Set(globs.flatMap((glob) => (reachesEveryDepth(glob) ? foundBy(glob) : [glob])))];
};
