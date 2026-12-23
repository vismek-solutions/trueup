import { isText, readFields, type Refuse } from "./fields.ts";
import type { Problem, Term } from "./model.ts";

export const TERMS_FILE = ".intents/terms.yaml";

export interface WrittenTerms {
  readonly terms: readonly Term[];
  readonly problems: readonly Problem[];
}

const FIX = `write each word with one sentence on what it means; an intent cannot be called ${TERMS_FILE}`;

export const parseTerms = (text: string): WrittenTerms => {
  const problems: Problem[] = [];
  const refuse: Refuse = (says, fix) => {
    problems.push({ file: TERMS_FILE, says, fix });
  };

  const fields = readFields(text, refuse);
  if (fields === undefined) return { terms: [], problems };

  const entries = Object.entries(fields);
  if (entries.length === 0) refuse("it explains no word", FIX);
  const terms = entries.flatMap(([name, means]) => {
    if (isText(means)) return [{ name, means: means.trim() }];
    refuse(`"${name}" has no sentence that explains it`, FIX);
    return [];
  });
  return { terms, problems };
};

const spaced = (text: string): string => ` ${(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ")}`;

// only the start of the last word has to match, so "rulebooks" finds the term "rulebook"
export const termsIn = (text: string, terms: readonly Term[]): readonly Term[] => {
  const words = spaced(text);
  const used = terms.filter(({ name }) => words.includes(spaced(name)));
  if (used.length === 0) return [];

  const explained = used.map(({ means }) => means).join("\n");
  return [
    ...used,
    ...termsIn(
      explained,
      terms.filter((term) => !used.includes(term)),
    ),
  ];
};
