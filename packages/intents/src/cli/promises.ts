import {
  type Intent,
  MISNAMED_TERMS,
  MISNAMED_TERMS_FILE,
  type ParsedIntent,
  type Problem,
  parseIntent,
  parseTerms,
  TERMS_FILE,
} from "@vismek-solutions/trueup-schema";
import type { Texts } from "../adapters/repository.ts";
import type { Place, Promises } from "../status/compare.ts";
import { mentionsIn } from "../status/tags.ts";

export interface WrittenPromises extends Promises {
  readonly invalid: readonly Problem[];
  readonly unexplained: readonly Problem[];
  readonly unfit: readonly Problem[];
}

const INTENT_FILE = /^\.intents\/.*\.ya?ml$/;
const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

const TERMS_FILES = new Set([TERMS_FILE, MISNAMED_TERMS_FILE]);

export const isIntentFile = (file: string): boolean => INTENT_FILE.test(file) && !TERMS_FILES.has(file);

export const holdsPromises = (file: string): boolean => INTENT_FILE.test(file) || SCRIPT_FILE.test(file);

const refusalsOf = (file: string, read: Exclude<ParsedIntent, { kind: "valid" }>): readonly Problem[] => {
  if (read.kind === "invalid") return read.problems;
  const says = `it is written in format ${read.format}, and this version reads format ${read.reads}`;
  return [{ file, says, fix: "update trueup and trueup-intents" }];
};

const repeatedIds = (intents: readonly Intent[]): readonly Problem[] =>
  intents.flatMap(({ file, id }, index) => {
    const first = intents.findIndex((intent) => intent.id === id);
    if (first === index) return [];
    const says = `${intents[first]?.file} already describes the intent "${id}"`;
    return [{ file, says, fix: "give one of the two another name" }];
  });

const mentionedIn = (texts: Texts): ReadonlyMap<string, readonly Place[]> => {
  const places = new Map<string, Place[]>();
  const scripts = [...texts].filter(([file, text]) => SCRIPT_FILE.test(file) && mentionsIn(text).length > 0);
  const lines = scripts.flatMap(([file, text]) =>
    text.split("\n").map((code, above) => ({ file, line: above + 1, code: code.trim() })),
  );
  for (const place of lines) {
    for (const tag of mentionsIn(place.code)) places.set(tag, [...(places.get(tag) ?? []), place]);
  }
  return places;
};

export const promisesIn = (texts: Texts): WrittenPromises => {
  const files = [...texts].filter(([file]) => isIntentFile(file));
  const parsed = files.map(([file, text]) => ({ file, read: parseIntent(file, text) }));
  const valid = parsed.flatMap(({ read }) => (read.kind === "valid" ? [read] : []));
  const intents = valid.map(({ intent }) => intent);
  const invalid = parsed.flatMap(({ file, read }) => (read.kind === "valid" ? [] : refusalsOf(file, read)));

  const explained = texts.get(TERMS_FILE);
  const { terms, problems } = explained === undefined ? { terms: [], problems: [] } : parseTerms(explained);
  return {
    intents,
    terms,
    namedIn: mentionedIn(texts),
    invalid: [...invalid, ...repeatedIds(intents)],
    unexplained: texts.has(MISNAMED_TERMS_FILE) ? [...problems, MISNAMED_TERMS] : problems,
    unfit: valid.flatMap(({ unfit }) => unfit),
  };
};
