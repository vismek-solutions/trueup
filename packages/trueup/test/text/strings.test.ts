import { describe, expect, it } from "vitest";
import { fixtureAt } from "../support/fixtures.ts";
import { readingText } from "../support/report.ts";

const { foundIn, messagesFor, pointedAt } = readingText(fixtureAt("guarded-strings"));

describe("prose written into a string", () => {
  it("is held to the marks and the words, in a plain string and in one carrying a value", async () => {
    expect(await messagesFor("no-prose-uses-a-banned-mark", "src/said.ts")).toEqual([
      'uses "—" where a full stop, a comma, a colon or a joining word would do',
    ]);
    expect(await messagesFor("no-prose-uses-a-banned-word", "src/said.ts")).toEqual([
      'uses "leverage" where "use" would do',
      'uses "leverage" where "use" would do',
    ]);
  });

  it("keeps the blank line inside one whole string, so a paragraph ends where it is written", async () => {
    expect(await messagesFor("no-passage-runs-past-its-limit", "src/said.ts")).toEqual([
      "runs to 3 sentences, more than the 2 allowed",
    ]);
  });

  it("is held to a banned phrase over a line break, but not across the value between its words", async () => {
    const source = `export const said = (list: string) => \`
      Sort all of it in
        order to win. Then keep the rest in \${list} order to go.
    \`;`;

    expect(await messagesFor("no-prose-uses-a-banned-word", "src/written.ts", source)).toEqual([
      'uses "in order to" where "to" would do',
    ]);
  });

  it("says a passage joined when the code runs cannot be read as the text it is", async () => {
    expect(await messagesFor("no-prose-is-assembled-from-parts", "src/said.ts")).toEqual([
      "builds a passage from parts, where one whole string would read as the text it is",
    ]);
  });

  it("reads a joined passage built from templates, as it reads one built from plain strings", async () => {
    expect(await messagesFor("no-prose-is-assembled-from-parts", "src/templated.ts")).toEqual([
      "builds a passage from parts, where one whole string would read as the text it is",
    ]);
  });

  it("is told from a name, a number and a path by four plain words with no code between them", async () => {
    const source = [
      'export const name = "leverage the total";',
      'export const range = "leverage 1 2 3 4";',
      'export const path = "leverage src/a.ts for the cached total";',
      'export const said = "leverage the cached total";',
    ].join("\n");

    expect(await pointedAt("no-prose-uses-a-banned-word", "src/written.ts", source)).toEqual([
      'leverage the cached total";',
    ]);
  });

  it("counts as joined only when two of the parts are prose", async () => {
    const parts = 'export const built = ["leverage the cached total", "src/a.ts", "now"].join(" ");\n';

    expect(await foundIn("no-prose-is-assembled-from-parts", "src/written.ts", parts)).toEqual([]);
  });

  it("is read in the files the rulebook names, a dotfile among them, and in no other", async () => {
    const said = 'export const said = "leverage the cached total";\n';
    const joined = 'export const built = ["It names the file.", "It names the claim."].join(" ");\n';

    expect(await foundIn("no-prose-uses-a-banned-word", "src/.said.ts", said)).toHaveLength(1);
    expect(await foundIn("no-prose-uses-a-banned-word", "src/deep/said.ts", said)).toEqual([]);
    expect(await foundIn("no-prose-is-assembled-from-parts", "src/.said.ts", joined)).toEqual([
      expect.objectContaining({ severity: "error", start: joined.indexOf("[") }),
    ]);
    expect(await foundIn("no-prose-is-assembled-from-parts", "src/deep/said.ts", joined)).toEqual([]);
  });
});
