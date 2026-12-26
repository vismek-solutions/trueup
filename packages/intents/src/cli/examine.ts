import { relative } from "node:path";
import { fileAt, repositoryRoot, sourcesIn, textsIn } from "../adapters/repository.ts";
import { type ReadResults, readResults, type Sources } from "../evidence/results.ts";
import type { Intent, Problem, Term } from "../intent/model.ts";
import { covering } from "../status/changes.ts";
import { judgeIntent } from "../status/judge.ts";
import type { JudgedIntent, Status } from "../status/model.ts";
import { unknownTags } from "../status/unknown.ts";
import { holdsPromises, isIntentFile, promisesIn, type WrittenPromises } from "./promises.ts";

export interface Examined {
  readonly invalid: readonly Problem[];
  readonly untrusted: readonly Problem[];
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

const doubted = (
  read: ReadResults,
  { intents, invalid }: Pick<WrittenPromises, "intents" | "invalid">,
  resultsFile: string,
): readonly Problem[] => {
  if (read.kind === "refused") return [{ file: resultsFile, ...read.refusal }];
  return invalid.length > 0 ? [] : unknownTags(intents, read.results);
};

const WAITS_FOR_A_TEST: ReadonlySet<Status> = new Set<Status>(["no test", "not signed"]);

const namedByATest = ({ claims }: JudgedIntent): boolean =>
  claims.some(({ status }) => !WAITS_FOR_A_TEST.has(status));

export const examine = (cwd: string, resultsPath: string | undefined): Examined => {
  const root = repositoryRoot(cwd);
  const sources = sourcesIn(root);
  const { intents, terms, namedIn, unexplained, overlong, ...written } = promisesIn(textsIn(root, holdsPromises));
  const read = readResults(resultsPath === undefined ? undefined : textAt(resultsPath));
  const evidence = {
    results: read.kind === "usable" ? read.results : undefined,
    sources,
    filesNaming: (tag: string) => [...new Set(namedIn.get(tag))],
  };

  const judged = intents.map((intent) => judgeIntent(intent, evidence));
  const tested = new Set(judged.filter(namedByATest).map(({ file }) => file));
  const misplaced = uncovered(
    intents.filter(({ file }) => tested.has(file)),
    sources,
  );
  const invalid = [...absent(sources), ...written.invalid, ...misplaced];

  return {
    invalid: [...invalid, ...unexplained, ...overlong],
    untrusted: doubted(read, { intents, invalid }, relative(root, resultsPath ?? root)),
    intents: judged,
    terms,
  };
};
