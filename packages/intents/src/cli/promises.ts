import type { Texts } from "../adapters/repository.ts";
import { overlongIn } from "../intent/lengths.ts";
import type { Intent, Problem } from "../intent/model.ts";
import { parseIntent } from "../intent/parse.ts";
import { MISNAMED_TERMS, MISNAMED_TERMS_FILE, parseTerms, TERMS_FILE } from "../intent/terms.ts";
import type { Place, Promises } from "../status/compare.ts";
import { mentionsIn } from "../status/tags.ts";
import { reservedIn } from "../status/unknown.ts";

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
  const parsed = [...texts].filter(([file]) => isIntentFile(file)).map(([file, text]) => parseIntent(file, text));
  const intents = parsed.flatMap((one) => (one.kind === "valid" ? [one.intent] : []));
  const invalid = parsed.flatMap((one) => (one.kind === "invalid" ? one.problems : []));

  const explained = texts.get(TERMS_FILE);
  const { terms, problems } = explained === undefined ? { terms: [], problems: [] } : parseTerms(explained);
  return {
    intents,
    terms,
    namedIn: mentionedIn(texts),
    invalid: [...invalid, ...repeatedIds(intents)],
    unexplained: texts.has(MISNAMED_TERMS_FILE) ? [...problems, MISNAMED_TERMS] : problems,
    unfit: intents.flatMap((intent) => [...overlongIn(intent), ...reservedIn(intent)]),
  };
};
