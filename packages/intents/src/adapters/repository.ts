import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Sources } from "../evidence/results.ts";

export type Texts = ReadonlyMap<string, string>;

interface Ran {
  readonly ok: boolean;
  readonly output: Buffer;
  readonly complaint: string;
}

export class GitFailed extends Error {
  readonly fix: string;

  constructor(says: string, fix: string) {
    super(says);
    this.fix = fix;
  }
}

const MAX_BUFFER = 256 * 1024 * 1024;

// a git hook sets these, and they would point git at another directory than the one asked about
const SET_BY_HOOKS = new Set(["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]);

// git lists a deleted file until the deletion is staged, also when a file now stands where its folder was
const NOT_A_FILE = new Set(["ENOENT", "EISDIR", "ENOTDIR"]);

const tryGit = (directory: string, args: readonly string[], input = ""): Ran => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !SET_BY_HOOKS.has(name)));
  const ran = spawnSync("git", ["-C", directory, ...args], { maxBuffer: MAX_BUFFER, env, input });
  if (ran.error !== undefined) {
    throw new GitFailed(`trueup intents could not run git: ${ran.error.message}`, "install git and put it on the PATH");
  }
  return { ok: ran.status === 0, output: ran.stdout, complaint: ran.stderr.toString("utf8").trim() };
};

const git = (directory: string, args: readonly string[], input?: string): Buffer => {
  const { ok, output, complaint } = tryGit(directory, args, input);
  if (!ok) {
    const fix = "run it in a repository that git can read, and start one with git init if there is none";
    throw new GitFailed(`trueup intents reads the project through git: ${complaint}`, fix);
  }
  return output;
};

const entriesOf = (output: Buffer): readonly string[] =>
  output
    .toString("utf8")
    .split("\0")
    .filter((entry) => entry !== "");

export const repositoryRoot = (directory: string): string =>
  git(directory, ["rev-parse", "--show-toplevel"]).toString("utf8").trim();

export const fileAt = (path: string): Buffer | undefined => {
  try {
    return readFileSync(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && NOT_A_FILE.has(String(error.code))) return undefined;
    throw error;
  }
};

const listedIn = (root: string): readonly string[] =>
  entriesOf(git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]));

export const filesIn = (root: string): readonly string[] =>
  listedIn(root).filter((file) => existsSync(join(root, file)));

const contentsIn = (root: string, wanted: (file: string) => boolean): readonly (readonly [string, Buffer])[] =>
  listedIn(root)
    .filter(wanted)
    .flatMap((file) => {
      const content = fileAt(join(root, file));
      return content === undefined ? [] : [[file, content] as const];
    });

export const sourcesIn = (root: string): Sources =>
  Object.fromEntries(
    contentsIn(root, () => true).map(([file, content]) => [file, createHash("sha256").update(content).digest("hex")]),
  );

export const textsIn = (root: string, wanted: (file: string) => boolean): Texts =>
  new Map(contentsIn(root, wanted).map(([file, content]) => [file, content.toString("utf8")]));

export interface SharedCommits {
  readonly commits: readonly string[];
  readonly ambiguous: boolean;
}

export const sharedCommits = (root: string, since: string): SharedCommits => {
  // git only warns about a name it knows twice, and a tag then wins over a branch
  const warned = ["-c", "core.warnAmbiguousRefs=true"];
  const { output, complaint } = tryGit(root, [...warned, "merge-base", "--all", "--end-of-options", "HEAD", since]);
  const commits = output.toString("utf8").split("\n").filter((commit) => commit !== "");
  return { commits, ambiguous: complaint.includes("is ambiguous") };
};

export const changedSince = (root: string, commit: string): readonly string[] => {
  const differing = entriesOf(git(root, ["diff", "-z", "--name-only", "--no-renames", commit, "--"]));
  const untracked = entriesOf(git(root, ["ls-files", "-z", "--others", "--exclude-standard"]));
  // git names a file in both lists once it has left the index and still stands on the disk
  return [...new Set([...differing, ...untracked])];
};

const idFrom = (root: string, args: readonly string[]): string => git(root, args).toString("utf8").trim();

export const contentIdAt = (root: string, commit: string, file: string): string =>
  idFrom(root, ["rev-parse", "--verify", "--end-of-options", `${commit}:${file}`]);

export const contentIdIn = (root: string, file: string): string => idFrom(root, ["hash-object", "--", file]);

export const textsAt = (root: string, commit: string, wanted: (file: string) => boolean): Texts => {
  const blobs = entriesOf(git(root, ["ls-tree", "-r", "-z", commit])).flatMap((entry) => {
    const [, blob, file = ""] = /^\d+ blob (\S+)\t(.*)$/s.exec(entry) ?? [];
    return blob !== undefined && wanted(file) ? [{ file, blob }] : [];
  });

  const batch = git(root, ["cat-file", "--batch"], blobs.map(({ blob }) => `${blob}\n`).join(""));
  let from = 0;
  return new Map(
    blobs.map(({ file }) => {
      const start = batch.indexOf("\n", from) + 1;
      const size = Number(batch.toString("utf8", from, start).trim().split(" ").at(-1));
      from = start + size + 1;
      return [file, batch.toString("utf8", start, start + size)];
    }),
  );
};
