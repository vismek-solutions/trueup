import { existsSync } from "node:fs";
import { DEFAULT_COMMAND } from "../../report/invocation.ts";
import { EXIT_BAD_USAGE, EXIT_CLEAN, EXIT_ERRORS, type CommandInput } from "../command.ts";
import { pagesIn } from "./location.ts";
import { type Page, WHOLE_PAGE } from "./page.ts";
import { allPages } from "./pages.ts";
import { nameOf, type Place, placesFor, readingAt } from "./place.ts";

const WIDTH = 24;

const USAGE = `usage: ${DEFAULT_COMMAND} docs [<topic>]`;

type Write = CommandInput["write"];

const listed = (pages: readonly Page[], write: Write): void => {
  for (const page of pages) write(`  ${page.key.padEnd(WIDTH)}${page.description}`);
};

const printed = (place: Place, write: Write): void => {
  const { page, section } = place;
  const { text, closed } = readingAt(place);
  const rest = section.anchor === WHOLE_PAGE ? closed : [...closed, page.key];

  write(`# ${page.title}`);
  write("");
  write(text);
  if (rest.length === 0) return;

  write("");
  write(`There is more on this page. ${DEFAULT_COMMAND} docs <topic> prints each of these:`);
  write("");
  for (const name of rest) write(`  ${name}`);
};

export function runDocs({ argv, write }: CommandInput): number {
  const directory = pagesIn(import.meta.dirname, import.meta.filename);
  if (!existsSync(directory)) {
    write("the guides did not ship with this install, so there is nothing to print");
    write(`  looked in ${directory}`);
    return EXIT_ERRORS;
  }

  const [topic, ...rest] = argv;
  if (rest.length > 0) {
    write(`unrecognised: ${argv.join(" ")}`);
    write(USAGE);
    return EXIT_BAD_USAGE;
  }

  const pages = allPages(directory);

  if (topic === undefined) {
    write(`${DEFAULT_COMMAND} docs <topic> prints one of these pages.`);
    write("");
    listed(pages, write);
    return EXIT_CLEAN;
  }

  const places = placesFor(pages, topic);
  const [first, ...others] = places;

  if (first === undefined) {
    write(`no page covers ${topic}`);
    write("");
    listed(pages, write);
    return EXIT_BAD_USAGE;
  }

  if (others.length > 0) {
    write(`${topic} appears in ${places.length} places, so name one of them:`);
    write("");
    for (const place of places) write(`  ${nameOf(place)}`);
    return EXIT_CLEAN;
  }

  printed(first, write);
  return EXIT_CLEAN;
}
