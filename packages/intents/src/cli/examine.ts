import { join, relative } from "node:path";
import { fileAt, repositoryRoot, sourcesIn } from "../adapters/repository.ts";
import { type ReadResults, readResults, type Sources } from "../evidence/results.ts";
import type { Intent, Problem, Term } from "../intent/model.ts";
import { parseIntent } from "../intent/parse.ts";
import { parseTerms, TERMS_FILE, type WrittenTerms } from "../intent/terms.ts";
import { covering } from "../status/changes.ts";
import { judgeIntent } from "../status/judge.ts";
import type { JudgedIntent } from "../status/model.ts";
import { tagsIn } from "../status/tags.ts";
import { unknownTags } from "../status/unknown.ts";

export interface Examined {
  readonly invalid: readonly Problem[];
  readonly untrusted: readonly Problem[];
  readonly intents: readonly JudgedIntent[];
  readonly terms: readonly Term[];
}

interface Written {
  readonly intents: readonly Intent[];
  readonly invalid: readonly Problem[];
}

const INTENT_FILE = /^\.intents\/.*\.ya?ml$/;
const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

const textAt = (path: string): string | undefined => fileAt(path)?.toString("utf8");

const repeatedIds = (intents: readonly Intent[]): readonly Problem[] =>
  intents.flatMap(({ file, id }, index) => {
    const first = intents.findIndex((intent) => intent.id === id);
    if (first === index) return [];
    const says = `${intents[first]?.file} already describes the intent "${id}"`;
    return [{ file, says, fix: "give one of the two another name" }];
  });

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

const writtenIn = (root: string, sources: Sources): Written => {
  const files = Object.keys(sources).filter((file) => INTENT_FILE.test(file) && file !== TERMS_FILE);
  if (files.length === 0) {
    const fix = "write one YAML file for each feature, such as .intents/sign-in.yaml";
    return { intents: [], invalid: [{ file: ".intents", says: "there is no intent file here", fix }] };
  }

  const parsed = files.map((file) => parseIntent(file, textAt(join(root, file)) ?? ""));
  const intents = parsed.flatMap((one) => (one.kind === "valid" ? [one.intent] : []));
  const invalid = parsed.flatMap((one) => (one.kind === "invalid" ? one.problems : []));
  return { intents, invalid: [...invalid, ...repeatedIds(intents), ...uncovered(intents, sources)] };
};

const explainedIn = (root: string, sources: Sources): WrittenTerms =>
  Object.hasOwn(sources, TERMS_FILE)
    ? parseTerms(textAt(join(root, TERMS_FILE)) ?? "")
    : { terms: [], problems: [] };

const namesIn = (root: string, sources: Sources): ReadonlyMap<string, readonly string[]> => {
  const files = new Map<string, string[]>();
  for (const file of Object.keys(sources).filter((one) => SCRIPT_FILE.test(one))) {
    for (const tag of tagsIn(textAt(join(root, file)) ?? "")) {
      files.set(tag, [...(files.get(tag) ?? []), file]);
    }
  }
  return files;
};

const doubted = (read: ReadResults, { intents, invalid }: Written, resultsFile: string): readonly Problem[] => {
  if (read.kind === "refused") return [{ file: resultsFile, ...read.refusal }];
  return invalid.length > 0 ? [] : unknownTags(intents, read.results);
};

export const examine = (cwd: string, resultsPath: string | undefined): Examined => {
  const root = repositoryRoot(cwd);
  const sources = sourcesIn(root);
  const written = writtenIn(root, sources);
  const { terms, problems } = explainedIn(root, sources);
  const read = readResults(resultsPath === undefined ? undefined : textAt(resultsPath));
  const names = namesIn(root, sources);
  const evidence = {
    results: read.kind === "usable" ? read.results : undefined,
    sources,
    filesNaming: (tag: string) => names.get(tag) ?? [],
  };

  return {
    invalid: [...written.invalid, ...problems],
    untrusted: doubted(read, written, relative(root, resultsPath ?? root)),
    intents: written.intents.map((intent) => judgeIntent(intent, evidence)),
    terms,
  };
};
