import { describe, expect, it } from "vitest";
import { pageFrom } from "../../../src/cli/docs/page.ts";
import { nameOf, placesFor, readingAt } from "../../../src/cli/docs/place.ts";

const PLACEMENT = `---
title: Placement
claims:
  - no-folder-is-full#directory-size
  - no-value-is-lost
---

Opening.

## Colocation

One customer.

### Types

A type is no reader.

## Directory size

Twelve files.

### Flat folders

Forty files.
`;

const pages = () => [
  pageFrom("index", "What it is."),
  pageFrom("agents/zones-by-hand", "Without a tool."),
  pageFrom("checks/index", "The table of files."),
  pageFrom("checks/placement", PLACEMENT),
  pageFrom("concepts/zones", "A zone holds files.\n\n## Order\n\nThe first one wins."),
];

const namesFor = (topic: string): readonly string[] => placesFor(pages(), topic).map(nameOf);

const readingOf = (topic: string) => placesFor(pages(), topic).map(readingAt);

describe("finding what a topic means", () => {
  it("takes the name of a page, in full before its end, and its end before a part", () => {
    expect(namesFor("index")).toEqual(["index"]);
    expect(namesFor("zones")).toEqual(["concepts/zones"]);
    expect(namesFor("place")).toEqual(["checks/placement"]);
    expect(namesFor("checks")).toEqual(["checks/index"]);
  });

  it("takes a claim to the section that explains it, or to the page when none is named", () => {
    expect(namesFor("no-folder-is-full")).toEqual(["checks/placement#directory-size"]);
    expect(namesFor("no-value-is-lost")).toEqual(["checks/placement"]);
  });

  it("takes any other word to every section that holds it", () => {
    expect(namesFor("files")).toEqual([
      "checks/index",
      "checks/placement#directory-size",
      "checks/placement#flat-folders",
      "concepts/zones",
    ]);
    expect(namesFor("nowhere")).toEqual([]);
  });

  it("takes a section by its name, also in the form a link in a guide has", () => {
    expect(namesFor("placement#flat-folders")).toEqual(["checks/placement#flat-folders"]);
    expect(namesFor("/checks/placement/#types")).toEqual(["checks/placement#types"]);
    expect(namesFor("/concepts/zones/")).toEqual(["concepts/zones"]);
    expect(namesFor("placement#no-such-section")).toEqual([]);
    expect(namesFor("no-value-is-lost#types")).toEqual([]);
  });
});

describe("reading a place", () => {
  it("prints the open part of a page and names the closed sections", () => {
    expect(readingOf("placement")).toEqual([
      {
        text: "Opening.\n\n## Colocation\n\nOne customer.\n\n## Directory size\n\nTwelve files.",
        closed: ["checks/placement#types", "checks/placement#flat-folders"],
      },
    ]);
  });

  it("stops a section at the next one of its level, and prints a closed one when asked for it", () => {
    expect(readingOf("placement#colocation")).toEqual([
      { text: "## Colocation\n\nOne customer.", closed: ["checks/placement#types"] },
    ]);
    expect(readingOf("placement#directory-size")).toEqual([
      { text: "## Directory size\n\nTwelve files.", closed: ["checks/placement#flat-folders"] },
    ]);
    expect(readingOf("placement#types")).toEqual([{ text: "### Types\n\nA type is no reader.", closed: [] }]);
  });
});
