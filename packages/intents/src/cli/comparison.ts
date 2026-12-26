import { changedSince, filesIn, repositoryRoot, sharedCommit, textsAt, textsIn } from "../adapters/repository.ts";
import type { Problem } from "../intent/model.ts";
import { type Compared, comparePromises } from "../status/compare.ts";
import { holdsPromises, promisesIn, type WrittenPromises } from "./promises.ts";

export type Comparison =
  | { readonly kind: "refused"; readonly problems: readonly Problem[] }
  | { readonly kind: "compared"; readonly commit: string; readonly compared: Compared };

const SHORT = 7;

const problemsIn = ({ invalid, unexplained }: WrittenPromises): readonly Problem[] => [...invalid, ...unexplained];

export const compareWith = (cwd: string, since: string): Comparison => {
  const root = repositoryRoot(cwd);
  const shared = sharedCommit(root, since);
  if (shared === undefined) {
    const fix = "fetch this commit and its history first, because a build server often fetches one commit only";
    return { kind: "refused", problems: [{ file: since, says: "git finds no commit to compare with", fix }] };
  }

  const commit = shared.slice(0, SHORT);
  const before = promisesIn(textsAt(root, shared, holdsPromises));
  const now = promisesIn(textsIn(root, holdsPromises));
  const problems = [
    ...problemsIn(now),
    ...now.overlong,
    ...problemsIn(before).map((problem) => ({ ...problem, file: `${commit}:${problem.file}` })),
  ];
  if (problems.length > 0) return { kind: "refused", problems };

  const files = { changed: changedSince(root, shared), present: filesIn(root) };
  return { kind: "compared", commit, compared: comparePromises(before, now, files) };
};
