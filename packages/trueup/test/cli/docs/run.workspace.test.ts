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

const capture = (argv: readonly string[]): { code: number; output: string } => {
  let output = "";
  const code = runDocs({ cwd: process.cwd(), argv, write: (line) => (output += `${line}\n`) });
  return { code, output };
};

describe("the docs command", () => {
  it("lists every page with a line about it", () => {
    const { code, output } = capture([]);

    expect(code).toBe(0);
    expect(output).toContain("concepts/zones");
    expect(output).toMatch(/concepts\/zones\s+\S.*\S/);
  });

  it("prints one page when a topic names it, without its path", () => {
    const { code, output } = capture(["zones"]);

    expect(code).toBe(0);
    expect(output).toContain("# Zones");
    expect(output).not.toContain("title: Zones");
  });

  it("prints every page the list names, under the name the list gives it", () => {
    const unprinted = allPages(GUIDES).filter(
      ({ key, title }) => !capture([key]).output.startsWith(`# ${title}\n`),
    );

    expect(unprinted.map((page) => page.key)).toEqual([]);
  });

  it("prints the section that explains a claim, and names the page and its closed sections", () => {
    const { code, output } = capture(["no-file-serves-two-readerships"]);

    expect(code).toBe(0);
    expect(output).toMatch(/^# Placement\n\n## One file answering to two audiences\n/);
    expect(output).not.toContain("## Directory size");
    expect(output).toMatch(
      /\n\nThere is more on this page. trueup docs <topic> prints each of these:\n\n( {2}checks\/placement#\S+\n)+ {2}checks\/placement\n$/,
    );
  });

  it("names only the page after a section that has nothing closed", () => {
    expect(capture(["fallow#running-both"]).output).toMatch(
      /upward\.\n\nThere is more[^\n]+\n\n {2}integrations\/fallow\n$/,
    );
  });

  it("lists the sections when a term appears in more than one", () => {
    const { code, output } = capture(["tsconfig"]);

    expect(code).toBe(0);
    expect(output).toMatch(/^tsconfig appears in \d+ places, so name one of them:\n\n/);
    expect(output).toContain("  concepts/boundaries#imports-your-build-tool-supplies\n");
    expect(output).toContain("  start/getting-started#if-you-use-path-aliases-or-import-stylesheets\n");
  });

  it("prints one place for every link a guide holds, since a reader copies them", () => {
    const links = allPages(GUIDES).flatMap(linksIn);

    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => !capture([link]).output.startsWith("# "))).toEqual([]);
  });

  it("falls back to the list when nothing covers the term", () => {
    const { code, output } = capture(["nothing-here-covers-this"]);

    expect(code).toBe(4);
    expect(output).toContain("no page covers nothing-here-covers-this");
    expect(output).toContain("concepts/zones");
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

  it("answers every topic of one call, and ends with the ones no page covers", () => {
    const [zones, seams] = [capture(["zones"]), capture(["seams"])];
    const missing = capture(["no-such-word"]);

    expect(capture(["zones", "seams"])).toEqual({ code: 0, output: `${zones.output}\n${seams.output}` });
    expect(capture(["zones", "no-such-word", "seams"])).toEqual({
      code: 4,
      output: `${zones.output}\n${seams.output}\n${missing.output}`,
    });
    expect(capture(["no-such-word", "nor-this-one"]).output).toMatch(
      /^no page covers no-such-word\nno page covers nor-this-one\n\n {2}\S/,
    );
  });
});
