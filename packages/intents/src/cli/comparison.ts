import type { Problem } from "@vismek-solutions/trueup-schema";
import {
  changedSince,
  contentIdAt,
  contentIdIn,
  filesIn,
  repositoryRoot,
  sharedCommits,
  textsAt,
  textsIn,
} from "../adapters/repository.ts";
import { type LineChange, lineChange } from "../status/changes.ts";
import { type Compared, comparePromises, type Promises } from "../status/compare.ts";
import { type NewTests, newTestsIn } from "../status/new-tests.ts";
import { holdsPromises, promisesIn, type WrittenPromises } from "./promises.ts";

export type Comparison =
  | { readonly kind: "refused"; readonly problems: readonly Problem[] }
  | {
      readonly kind: "compared";
      readonly commit: string;
      readonly before: Promises;
      readonly now: Promises;
      readonly compared: Compared;
      readonly newTests: readonly NewTests[];
      readonly unfit: readonly Problem[];
      readonly linesIn: (file: string) => LineChange;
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

const VITEST_SETTINGS = /(?:^|\/)vite(?:st)?(?:\.[\w-]+)?\.config\.[^/]+$/;

const isVitestSettings = (file: string): boolean => VITEST_SETTINGS.test(file);

const isCompared = (file: string): boolean => holdsPromises(file) || isVitestSettings(file);

export const compareWith = (cwd: string, since: string): Comparison => {
  const root = repositoryRoot(cwd);
  const commit = startOf(root, since);
  if (typeof commit !== "string") return { kind: "refused", problems: [{ file: since, ...commit }] };

  const had = textsAt(root, commit, isCompared);
  const has = textsIn(root, isCompared);
  const before = promisesIn(had);
  const now = promisesIn(has);
  const { unfit } = now;
  const unread = problemsIn(now);
  const unreadBefore = problemsIn(before).map((problem) => ({ ...problem, file: `${shortName(commit)}:${problem.file}` }));
  if (unread.length + unreadBefore.length > 0) {
    return { kind: "refused", problems: [...unread, ...unfit, ...unreadBefore] };
  }

  const changed = changedSince(root, commit);
  const changedSettings = changed
    .filter(isVitestSettings)
    .map((file) => ({
      file,
      was: had.has(file) ? contentIdAt(root, commit, file) : null,
      now: has.has(file) ? contentIdIn(root, file) : null,
    }));
  return {
    kind: "compared",
    commit,
    before,
    now,
    compared: comparePromises(before, now, { changed: new Set(changed), changedSettings, present: filesIn(root) }),
    newTests: newTestsIn(before, now),
    unfit,
    linesIn: (file) => lineChange(had.get(file) ?? "", has.get(file) ?? ""),
  };
};
