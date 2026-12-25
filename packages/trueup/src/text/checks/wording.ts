import type { Passage, TextIssue } from "../model.ts";
import { maskedProse } from "../spans.ts";

export interface WordSwap {
  readonly word: string;
  readonly instead: string;
}

const METACHARACTER = /[.*+?^${}()|[\]\\]/g;

// a letter of these scripts can stand directly beside a whole word, so it does not make that word longer
const JOINED = ["Han", "Hira", "Kana", "Hang", "Thai", "Laoo", "Khmr", "Mymr"];
const LETTER = `[\\p{L}--[${JOINED.map((script) => `\\p{scx=${script}}`).join("")}]]`;

const OPENS_IN_A_LETTER = /^[\p{L}\w]/u;
const ENDS_IN_A_LETTER = /[\p{L}\p{M}\w]$/u;

// an underscore is part of a word only between two characters of it, and marks emphasis at the edge of one
const NOT_AFTER_A_LETTER = `(?<!${LETTER}\\p{M}*|\\d|[\\p{L}\\d]_+)`;
const NOT_BEFORE_A_LETTER = `(?!${LETTER}|\\p{M}|\\d|_+[\\p{L}\\d])`;

const wholeWord = (word: string): RegExp => {
  const before = OPENS_IN_A_LETTER.test(word) ? NOT_AFTER_A_LETTER : "";
  const after = ENDS_IN_A_LETTER.test(word) ? NOT_BEFORE_A_LETTER : "";

  return new RegExp(`${before}${word.replace(METACHARACTER, "\\$&")}${after}`, "giv");
};

export const wordIssues = (passages: readonly Passage[], swaps: readonly WordSwap[]): readonly TextIssue[] => {
  const banned = swaps.map(({ word, instead }) => ({ pattern: wholeWord(word), instead }));

  return passages.flatMap((passage) => {
    const prose = maskedProse(passage.text);

    return banned.flatMap(({ pattern, instead }) =>
      [...prose.matchAll(pattern)].map((match) => ({
        message: `uses "${match[0]}" where "${instead}" would do`,
        start: passage.start + match.index,
      })),
    );
  });
};
