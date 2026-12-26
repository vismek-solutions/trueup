import { type Page, type Section, WHOLE_PAGE } from "./page.ts";

export interface Place {
  readonly page: Page;
  readonly section: Section;
}

export interface Reading {
  readonly text: string;
  readonly closed: readonly string[];
}

type Search = (page: Page, term: string) => readonly Section[];

// the site shows headings down to this level and folds the ones below
const OPEN_LEVEL = 2;

export const nameOf = ({ page, section }: Place): string =>
  section.anchor === WHOLE_PAGE ? page.key : `${page.key}#${section.anchor}`;

const byName =
  (matches: (key: string, term: string) => boolean): Search =>
  (page, term) =>
    matches(page.key, term) ? page.sections.slice(0, 1) : [];

const NAMES_CLOSEST_FIRST: readonly Search[] = [
  byName((key, term) => key === term || key === `${term}/index`),
  byName((key, term) => key.endsWith(`/${term}`)),
  byName((key, term) => key.includes(term)),
];

const explaining: Search = (page, term) =>
  page.sections.filter(({ anchor }) =>
    page.claims.some((claim) => claim.name === term && claim.anchor === anchor),
  );

const mentioning: Search = (page, term) => page.sections.filter(({ text }) => text.includes(term));

const firstFound = (pages: readonly Page[], term: string, searches: readonly Search[]): readonly Place[] => {
  for (const search of searches) {
    const found = pages.flatMap((page) => search(page, term).map((section) => ({ page, section })));
    if (found.length > 0) return found;
  }
  return [];
};

// a link printed in a guide is written as /checks/seams/#fixing-one
const withoutSlashes = (topic: string): string => topic.replace(/^\/|\/(?=#|$)/g, "");

export const placesFor = (pages: readonly Page[], topic: string): readonly Place[] => {
  const [term = "", anchor] = withoutSlashes(topic).split("#");
  if (anchor === undefined) return firstFound(pages, term, [...NAMES_CLOSEST_FIRST, explaining, mentioning]);

  return firstFound(pages, term, NAMES_CLOSEST_FIRST).flatMap(({ page }) =>
    page.sections.filter((section) => section.anchor === anchor).map((section) => ({ page, section })),
  );
};

export const readingAt = ({ page, section }: Place): Reading => {
  const after = page.sections.slice(page.sections.indexOf(section) + 1);
  const end = after.findIndex(({ level }) => level <= section.level);
  const inside = end === -1 ? after : after.slice(0, end);
  const closed = inside.filter(({ level }) => level > OPEN_LEVEL);

  return {
    text: [section, ...inside.filter(({ level }) => level <= OPEN_LEVEL)]
      .map(({ text }) => text)
      .join("\n\n"),
    closed: closed.map((inner) => nameOf({ page, section: inner })),
  };
};
