import { changedSince, filesIn, repositoryRoot, sharedCommits, textsAt, textsIn } from "../adapters/repository.ts";
import type { Intent, Problem } from "../intent/model.ts";
import { type Compared, comparePromises } from "../status/compare.ts";
import { holdsPromises, promisesIn, type WrittenPromises } from "./promises.ts";

export type Comparison =
  | { readonly kind: "refused"; readonly problems: readonly Problem[] }
  | {
      readonly kind: "compared";
      readonly commit: string;
      readonly before: readonly Intent[];
      readonly now: readonly Intent[];
      readonly compared: Compared;
    };

export const shortName = (commit: string): string => commit.slice(0, 7);

const problemsIn = ({ invalid, unexplained }: WrittenPromises): readonly Problem[] => [...invalid, ...unexplained];

const MISSING = {
  says: "git finds no commit to compare with",
  fix: "fetch this commit and its history first, because a build server often fetches one commit only",
};

const AMBIGUOUS = {
  says: "git knows this name more than once, for example as a branch and as a tag",
  fix: "delete the one that does not belong there, or give the full name, such as refs/remotes/origin/main",
};

const SEVERAL = {
  says: "your branch and this commit share more than one starting point, so there are several earlier versions",
  fix: "merge this commit into your branch, then run the command again",
};

const startOf = (root: string, since: string): string | Omit<Problem, "file"> => {
  const { commits, ambiguous } = sharedCommits(root, since);
  const [commit, ...others] = commits;
  if (ambiguous) return AMBIGUOUS;
  if (commit === undefined) return MISSING;
  return others.length === 0 ? commit : SEVERAL;
};

export const compareWith = (cwd: string, since: string): Comparison => {
  const root = repositoryRoot(cwd);
  const commit = startOf(root, since);
  if (typeof commit !== "string") return { kind: "refused", problems: [{ file: since, ...commit }] };

  const before = promisesIn(textsAt(root, commit, holdsPromises));
  const now = promisesIn(textsIn(root, holdsPromises));
  const problems = [
    ...problemsIn(now),
    ...now.overlong,
    ...problemsIn(before).map((problem) => ({ ...problem, file: `${shortName(commit)}:${problem.file}` })),
  ];
  if (problems.length > 0) return { kind: "refused", problems };

  const files = { changed: changedSince(root, commit), present: filesIn(root) };
  return {
    kind: "compared",
    commit,
    before: before.intents,
    now: now.intents,
    compared: comparePromises(before, now, files),
  };
};
