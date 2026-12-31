import type { Term } from "@vismek-solutions/trueup-schema";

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
