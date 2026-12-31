import { isText, parseWritten, type Problem } from "../shared/written.ts";
import type { Term } from "./model.ts";

export const TERMS_FILE = ".intents/terms.yaml";
export const MISNAMED_TERMS_FILE = ".intents/terms.yml";

export const MISNAMED_TERMS: Problem = {
  file: MISNAMED_TERMS_FILE,
  says: `the list of terms is read only from ${TERMS_FILE}`,
  fix: "rename it to terms.yaml",
};

export interface WrittenTerms {
  readonly terms: readonly Term[];
  readonly problems: readonly Problem[];
}

const FIX = `write each word with one sentence on what it means; an intent cannot be called ${TERMS_FILE}`;

export const parseTerms = (text: string): WrittenTerms => {
  const terms: Term[] = [];
  const parsed = parseWritten({ file: TERMS_FILE, text }, (fields, refuse) => {
    const entries = Object.entries(fields);
    if (entries.length === 0) refuse("it explains no word", FIX);
    for (const [name, means] of entries) {
      if (isText(means)) terms.push({ name, means: means.trim() });
      else refuse(`"${name}" has no sentence that explains it`, FIX, name);
    }
  });
  return { terms, problems: parsed.kind === "invalid" ? parsed.problems : [] };
};
