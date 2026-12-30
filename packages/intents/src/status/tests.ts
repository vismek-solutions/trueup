import type { RecordedTest, Results } from "../evidence/results.ts";
import { isTechnicalTag, tagsIn, technicalTagOf } from "./tags.ts";

export interface TestsOfFile {
  readonly file: string;
  readonly tests: readonly Pick<RecordedTest, "title" | "state">[];
}

export interface TestsSeen {
  readonly recorded: number;
  readonly unsorted: readonly TestsOfFile[];
  readonly notLoaded: readonly string[];
}

const testsWhere = (
  { files }: Results,
  fits: (tags: readonly string[]) => boolean,
): readonly TestsOfFile[] =>
  files
    .map(({ file, tests }) => ({
      file,
      tests: tests.filter(({ title }) => fits(tagsIn(title))).map(({ title, state }) => ({ title, state })),
    }))
    .filter(({ tests }) => tests.length > 0);

export const technicalTestsOf = (intent: string, results: Results): readonly TestsOfFile[] =>
  testsWhere(results, (tags) => tags.includes(technicalTagOf(intent)) && tags.every(isTechnicalTag));

export const testsSeenIn = (results: Results): TestsSeen => ({
  recorded: results.files.flatMap(({ tests }) => tests).length,
  unsorted: testsWhere(results, (tags) => tags.length === 0),
  notLoaded: results.files.filter(({ loaded, tests }) => !loaded && tests.length === 0).map(({ file }) => file),
});
