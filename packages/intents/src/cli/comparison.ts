import { changedSince, filesIn, repositoryRoot, sharedCommit, textsAt, textsIn } from "../adapters/repository.ts";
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

export const compareWith = (cwd: string, since: string): Comparison => {
  const root = repositoryRoot(cwd);
  const commit = sharedCommit(root, since);
  if (commit === undefined) {
    const fix = "fetch this commit and its history first, because a build server often fetches one commit only";
    return { kind: "refused", problems: [{ file: since, says: "git finds no commit to compare with", fix }] };
  }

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
