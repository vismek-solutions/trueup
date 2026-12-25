import type { Span } from "./model.ts";

const TERMINAL = /[.!?।。！？]/;
// a caseless script opens a sentence with an ordinary letter, so Lo counts beside Lu
const OPENS_A_SENTENCE = /[\p{Lu}\p{Lo}0-9`[*_"(]/u;
const GAP_THEN_CHARACTER = /^([*_)"]*)\s+(\S)/;
const LOWERCASE = /\p{Ll}/u;
const LAST_WORD = /[^\s("[*_/]*$/;
const ABBREVIATIONS = new Set(["etc.", "vs.", "cf.", "no.", "al.", "fig."]);
// each of these ends a sentence too, so only a lowercase letter after it says that the sentence goes on
const SHORTENED = new Set(
  "approx. ca. eg. esp. est. ex. excl. ie. inc. incl. ltd. max. min. resp.".split(" "),
);

// a quoted or bracketed remark may end in a mark of its own while the sentence around it goes on
const opensSentence = (closing: string, character: string): boolean =>
  OPENS_A_SENTENCE.test(character) || (closing === "" && LOWERCASE.test(character));

const abbreviated = (text: string, at: number, next: string): boolean => {
  const word = `${LAST_WORD.exec(text.slice(0, at))?.[0] ?? ""}.`.toLowerCase();
  if (word.slice(0, -1).includes(".") || ABBREVIATIONS.has(word)) return true;
  return LOWERCASE.test(next) && SHORTENED.has(word);
};

export function sentencesIn(text: string): readonly Span[] {
  const spans: Span[] = [];
  let start = 0;

  for (let at = 0; at < text.length; at += 1) {
    const character = text[at];
    if (character === undefined || !TERMINAL.test(character)) continue;

    const gap = GAP_THEN_CHARACTER.exec(text.slice(at + 1));
    if (gap === null) continue;
    const [, closing = "", next = ""] = gap;
    if (!opensSentence(closing, next)) continue;
    if (character === "." && abbreviated(text, at, next)) continue;

    const end = at + 1;
    spans.push({ text: text.slice(start, end), start, end });
    start = end + gap[0].length - 1;
  }

  if (text.slice(start).trim() !== "") {
    spans.push({ text: text.slice(start), start, end: text.length });
  }

  return spans;
}

export const wordsIn = (text: string): readonly string[] => text.split(/\s+/).filter((word) => word !== "");
