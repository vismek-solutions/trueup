import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { filesUnder } from "../../adapters/node-files.ts";
import { manifestIn } from "../../config/manifest.ts";
import { foldersNamedBy, isExclusion, memberDirectories } from "../../config/member-folders.ts";
import { toPosix } from "../../paths/posix.ts";

const WORKSPACE_FILES = ["pnpm-workspace.yaml", "pnpm-workspace.yml"];

const PACKAGES_KEY = /^packages:\s*(?:\s#.*)?$/;

const SEQUENCE = /^\s*-\s*(".*?"|'.*?'|.+?)\s*(?:\s#.*)?$/;

const LIST_IN_BRACKETS = /^packages:(?:\s+#.*)*\s*\[/m;

const PART_IN_BRACKETS = /"([^"]*)"|'([^']*)'|\s#.*|(\])|([^\s,[\]]+)/g;

const unquoted = (value: string): string => value.replace(/^["']|["']$/g, "");

const listedInBrackets = (text: string): readonly string[] | null => {
  const opening = LIST_IN_BRACKETS.exec(text);
  if (opening === null) return null;

  const globs: string[] = [];
  for (const part of text.slice(opening.index + opening[0].length).matchAll(PART_IN_BRACKETS)) {
    const [, double, single, end, plain] = part;
    if (end !== undefined) break;
    const glob = double ?? single ?? plain;
    if (glob !== undefined) globs.push(glob);
  }
  return globs;
};

const listedByLine = (text: string): readonly string[] => {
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

const packagesIn = (text: string): readonly string[] => listedInBrackets(text) ?? listedByLine(text);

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

const folderIn = (root: string, path: string): string => toPosix(relative(root, path));

const packageFoldersIn = (root: string): readonly string[] =>
  filesUnder({ roots: [root], wanted: (path) => basename(path) === "package.json" })
    .map((path) => folderIn(root, dirname(path)))
    .sort();

export const membersFrom = (root: string, globs: readonly string[]): readonly string[] => {
  const packages = packageFoldersIn(root);
  const exclusions = globs.filter(isExclusion);
  const reachesOnlyPackages = (glob: string): boolean =>
    !glob.includes("**") &&
    memberDirectories(root, [glob, ...exclusions]).every((folder) => packages.includes(folderIn(root, folder)));

  const kept = new Set(globs.filter((glob) => isExclusion(glob) || reachesOnlyPackages(glob)));
  const listed = foldersNamedBy(globs);
  const covered = foldersNamedBy([...kept]);
  const found = packages.filter((folder) => listed.matches(folder) && !covered.matches(folder));

  return [...new Set(globs.flatMap((glob) => (kept.has(glob) ? [glob] : found)))];
};
