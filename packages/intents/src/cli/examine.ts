import { relative } from "node:path";
import type { Intent, Problem, Term } from "@vismek-solutions/trueup-schema";
import { fileAt, repositoryRoot, sourcesIn, textsIn } from "../adapters/repository.ts";
import { type Results, readResults, type Sources } from "../evidence/results.ts";
import { covering } from "../status/changes.ts";
import { judgeIntent } from "../status/judge.ts";
import type { JudgedIntent, Status } from "../status/model.ts";
import { type TestsSeen, testsSeenIn } from "../status/tests.ts";
import { type FilesByName, unheldNames, unknownTags } from "../status/unknown.ts";
import { holdsPromises, isIntentFile, promisesIn, type WrittenPromises } from "./promises.ts";

export interface Examined {
  readonly invalid: readonly Problem[];
  readonly untrusted: readonly Problem[];
  readonly unread: Problem | undefined;
  readonly unheld: FilesByName;
  readonly tests: TestsSeen | undefined;
  readonly intents: readonly JudgedIntent[];
  readonly terms: readonly Term[];
}

const textAt = (path: string): string | undefined => fileAt(path)?.toString("utf8");

const absent = (sources: Sources): readonly Problem[] => {
  if (Object.keys(sources).some(isIntentFile)) return [];
  const fix = "write one YAML file for each feature, such as .intents/sign-in.yaml";
  return [{ file: ".intents", says: "there is no intent file here", fix }];
};

const uncovered = (intents: readonly Intent[], sources: Sources): readonly Problem[] =>
  intents.flatMap(({ file, covers }) =>
    covers
      .filter((pattern) => !Object.keys(sources).some(covering([pattern])))
      .map((pattern) => ({
        file,
        says: `"covers" names ${pattern}, and no file matches it`,
        fix: "correct the path, which starts at the root of the repository",
      })),
  );

type Recorded =
  | { readonly results: Results; readonly unread: undefined }
  | { readonly results: undefined; readonly unread: Problem };

const NOT_GIVEN: Problem = {
  file: "--results",
  says: "no file was given",
  fix: "add --results=<path>, with the file the trueup-intents reporter wrote",
};

const recordedAt = (root: string, path: string | undefined): Recorded => {
  if (path === undefined) return { results: undefined, unread: NOT_GIVEN };

  const read = readResults(textAt(path));
  return read.kind === "usable"
    ? { results: read.results, unread: undefined }
    : { results: undefined, unread: { file: relative(root, path), ...read.refusal } };
};

const doubted = (
  recorded: Recorded,
  { intents, invalid }: Pick<WrittenPromises, "intents" | "invalid">,
): readonly Problem[] => {
  if (recorded.unread !== undefined) return [recorded.unread];
  return invalid.length > 0 ? [] : unknownTags(intents, recorded.results);
};

const WAITS_FOR_A_TEST: ReadonlySet<Status> = new Set<Status>(["no test", "not signed"]);

const namedByATest = ({ claims }: JudgedIntent): boolean =>
  claims.some(({ status }) => !WAITS_FOR_A_TEST.has(status));

export const examine = (cwd: string, resultsPath: string | undefined): Examined => {
  const root = repositoryRoot(cwd);
  const sources = sourcesIn(root);
  const { intents, terms, namedIn, unexplained, unfit, ...written } = promisesIn(textsIn(root, holdsPromises));
  const recorded = recordedAt(root, resultsPath);
  const filesByName = new Map(
    [...namedIn].map(([tag, places]) => [tag, [...new Set(places.map(({ file }) => file))]] as const),
  );
  const evidence = {
    results: recorded.results,
    sources,
    filesNaming: (tag: string) => filesByName.get(tag) ?? [],
  };

  const judged = intents.map((intent) => judgeIntent(intent, evidence));
  const tested = new Set(judged.filter(namedByATest).map(({ file }) => file));
  const misplaced = uncovered(
    intents.filter(({ file }) => tested.has(file)),
    sources,
  );
  const invalid = [...absent(sources), ...written.invalid, ...misplaced];

  return {
    invalid: [...invalid, ...unexplained, ...unfit],
    untrusted: doubted(recorded, { intents, invalid }),
    unread: recorded.unread,
    unheld: invalid.length > 0 ? new Map() : unheldNames(intents, filesByName),
    tests: recorded.results === undefined ? undefined : testsSeenIn(recorded.results),
    intents: judged,
    terms,
  };
};
