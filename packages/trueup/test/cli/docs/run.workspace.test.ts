import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { allPages } from "../../../src/cli/docs/pages.ts";
import { runDocs } from "../../../src/cli/docs/run.ts";

const GUIDES = fileURLToPath(new URL("../../../../../apps/docs/src/content/docs", import.meta.url));

const claimsDeclared = (): readonly string[] =>
  allPages(GUIDES).flatMap((page) => page.claims.map((claim) => claim.name));

const LINK = /\]\((\/[^)\s]+|#[^)\s]+)\)/g;

const linksIn = ({ key, sections }: ReturnType<typeof allPages>[number]): readonly string[] =>
  sections
    .flatMap(({ text }) => [...text.matchAll(LINK)].map(([, link = ""]) => link))
    .map((link) => (link.startsWith("#") ? `${key}${link}` : link));

const printedFor = (topic: string): string => {
  let output = "";
  runDocs({ cwd: process.cwd(), argv: [topic], write: (line) => (output += `${line}\n`) });
  return output;
};

describe("the guides as the docs command reads them", () => {
  it("prints every page the list names, under the name the list gives it", () => {
    const unprinted = allPages(GUIDES).filter(
      ({ key, title }) => !printedFor(key).startsWith(`# ${title}\n`),
    );

    expect(unprinted.map((page) => page.key)).toEqual([]);
  });

  it("prints one place for every link a guide holds, since a reader copies them", () => {
    const links = allPages(GUIDES).flatMap(linksIn);

    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => !printedFor(link).startsWith("# "))).toEqual([]);
  });

  it("leaves every claim owned by one page, so no claim name lands on a menu", () => {
    const declared = claimsDeclared();
    const twice = declared.filter((claim, index) => declared.indexOf(claim) !== index);

    expect(declared.length).toBeGreaterThan(0);
    expect(twice).toEqual([]);
  });

  it("finds the section every claim names", () => {
    const lost = allPages(GUIDES).flatMap(({ claims, sections }) =>
      claims.filter(({ anchor }) => !sections.some((section) => section.anchor === anchor)),
    );

    expect(lost).toEqual([]);
  });
});
