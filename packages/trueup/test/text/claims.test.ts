import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { check, type CheckOptions } from "../../src/main.ts";
import { fixtureAt } from "../support/fixtures.ts";
import { findingsIn, messagesIn, readingText, reportForConfig } from "../support/report.ts";

const PROJECT = fixtureAt("guarded-text");
const PAGE = "docs/written.md";
const { foundIn, messagesFor, pointedAt } = readingText(PROJECT);

const checkedWith = async (text: CheckOptions["text"], source = "") =>
  await check({
    root: PROJECT,
    roots: [join(PROJECT, "src"), join(PROJECT, "docs")],
    zones: [{ name: "src", patterns: ["src/**"] }],
    assets: ["docs/**/*.md"],
    text,
    overlay: new Map([[join(PROJECT, PAGE), source]]),
  });

describe("a mark the project banned", () => {
  const CLAIM = "no-prose-uses-a-banned-mark";

  it("names the mark and what belongs in its place", async () => {
    expect(await messagesFor(CLAIM, "docs/loose.md")).toEqual([
      'uses "—" where a full stop, a comma, a colon or a joining word would do',
    ]);
  });

  it("says nothing about a mark inside a fenced block or a table", async () => {
    expect(await messagesFor(CLAIM, "docs/clean.md")).toEqual([]);
  });

  it("says nothing about a mark in frontmatter, inline code, a command line option or any line of an html comment", async () => {
    expect(await messagesFor(CLAIM, "docs/shapes.md")).toEqual([]);
    expect(await messagesFor(CLAIM, PAGE, "Write `a —` here.\n")).toEqual([]);
  });

  it("tells an option from a mark by the gap before it and the letter after it", async () => {
    const source = '--dots names a flag.\n\nPass --next, or "--dots".\n\nOne -- two.\n\nRead one--two here.\n';

    expect(await pointedAt(CLAIM, PAGE, source)).toEqual(["-- two.", "--two here."]);
  });
});

describe("a word the project banned", () => {
  const CLAIM = "no-prose-uses-a-banned-word";

  it("names the word as written and the one that replaces it", async () => {
    expect(await messagesFor(CLAIM, "docs/loose.md")).toEqual([
      'uses "Leverage" where "use" would do',
    ]);
  });

  it("says nothing about the word inside a fenced block", async () => {
    expect(await messagesFor(CLAIM, "docs/clean.md")).toEqual([]);
  });

  it("says nothing about the word on the line that closes an html comment", async () => {
    expect(await messagesFor(CLAIM, "docs/shapes.md")).toEqual([]);
  });

  it("reads on past a comment marker that stands in inline code, rather than going quiet", async () => {
    expect(await messagesFor(CLAIM, "docs/comments.md")).toEqual([
      'uses "Leverage" where "use" would do',
    ]);
  });
});

describe("the parts of a page that hold prose", () => {
  const CLAIM = "no-prose-uses-a-banned-word";

  it("hold the text beside inline code, and after a backtick that never closes", async () => {
    expect(await pointedAt(CLAIM, PAGE, "Write `one` then leverage `two`.\n")).toEqual(["leverage `two`."]);
    expect(await pointedAt(CLAIM, PAGE, "A stray ` stands here, so leverage it.\n")).toEqual(["leverage it."]);
  });

  it("hold the text after a link target, a url, a comment and a fenced block, and none of those four", async () => {
    const source = [
      "Read the [guide](/leverage/) and leverage one.",
      "",
      "Open https://example.com/leverage and leverage two.",
      "",
      "Here <!-- leverage --> we leverage three.",
      "",
      "```sh",
      "npx trueup",
      "",
      "leverage it",
      "```",
      "",
      "Now leverage four.",
    ].join("\n");

    expect(await pointedAt(CLAIM, PAGE, source)).toEqual([
      "leverage one.",
      "leverage two.",
      "leverage three.",
      "leverage four.",
    ]);
  });

  it("leave out a fenced block up to the mark that opened it, whatever other block it shows", async () => {
    const source = ['````md', 'leverage it', '```sh', 'leverage it', '```', 'leverage it', '````', 'Leverage one.', '', '~~~', 'leverage it', '```', 'leverage it', '~~~', 'Leverage two.', '', '```md', 'leverage it', '```sh', 'leverage it', '`````  ', 'Leverage three.', '', '```', 'leverage it'].join("\n");

    expect(await pointedAt(CLAIM, PAGE, source)).toEqual(["Leverage one.", "Leverage two.", "Leverage three."]);
  });

  it("leave out front matter, but nothing of a page that only holds the line it opens with", async () => {
    const real = "---  \ntitle: One\nsummary: leverage it\n---  \nLeverage this.\n\nRead on.\n";

    expect(await pointedAt(CLAIM, PAGE, real)).toEqual(["Leverage this."]);
    expect(await pointedAt(CLAIM, PAGE, "---\n\nLeverage this.\n")).toEqual(["Leverage this."]);
    expect(await pointedAt(CLAIM, PAGE, "Leverage this.\n\n---\n\nRead on.\n")).toEqual(["Leverage this."]);
  });

  it("leave out every line of a comment, and start again below the line that closes it", async () => {
    const spread = "<!-- one\nleverage two\nleverage three -->\nLeverage it.\n";

    expect(await pointedAt(CLAIM, PAGE, spread)).toEqual(["Leverage it."]);
    expect(await pointedAt(CLAIM, PAGE, "An arrow --> here. <!-- one\n\nleverage two -->\n")).toEqual([]);
  });
});

describe("a passage past the length the project set", () => {
  const CLAIM = "no-passage-runs-past-its-limit";

  it("counts the words in a sentence and the sentences in a paragraph", async () => {
    expect(await messagesFor(CLAIM, "docs/loose.md")).toEqual([
      "runs to 16 words in one sentence, more than the 12 allowed",
      "runs to 3 sentences, more than the 2 allowed",
      "runs to 14 words in one sentence, more than the 12 allowed",
      "runs to 18 words in one sentence, more than the 12 allowed",
    ]);
  });

  it("reads a list item and the lines wrapping under it as one passage", async () => {
    const source = await readFile(join(PROJECT, "docs/loose.md"), "utf8");
    const wrapped = (await foundIn(CLAIM, "docs/loose.md")).at(-1);

    expect(wrapped?.start).toBe(source.indexOf("__name__"));
  });

  it("reads a boundary the same whatever stands at it: inline code, a url, an underline, a lowercase name", async () => {
    expect(await messagesFor(CLAIM, "docs/edges.md")).toEqual([]);
    expect(await messagesFor(CLAIM, PAGE, "Is it yes or is it no? Then say which one of them.\n")).toEqual([]);
  });

  it("counts a heading, an item and a paragraph apart, and none of the marks that open them", async () => {
    const source = [
      "# One two three four five six seven eight nine ten eleven twelve",
      "This line starts right below it.",
      "",
      "- One two three four five six seven eight nine ten eleven twelve",
      "- One. Two. Three.",
    ].join("\n");

    expect(await messagesFor(CLAIM, PAGE, source)).toEqual([]);
  });

  it("tells paragraphs apart in a page with Windows line endings, or with a tab at the end of its lines", async () => {
    const lines = ["One. Two.", "", "Three. Four.", "***", "Five. Six. Seven.", ""];
    const saidWith = async (ending: string) => await messagesFor(CLAIM, PAGE, lines.join(ending));
    const found = ["runs to 3 sentences, more than the 2 allowed"];

    expect(await saidWith("\n")).toEqual(found);
    expect(await saidWith("\r\n")).toEqual(found);
    expect(await saidWith("\t\n")).toEqual(found);
  });

  it("points at the first word of the sentence, in the middle of a paragraph and at the top of a page", async () => {
    const long = "One two three four five six\nseven eight nine ten eleven twelve thirteen.\n";

    expect(await pointedAt(CLAIM, PAGE, long)).toEqual(["One two three four five six"]);
    expect(await pointedAt(CLAIM, PAGE, `It is short. ${long}`)).toEqual(["One two three four five six"]);
    expect(await pointedAt(CLAIM, PAGE, `It is short. \`Zero\` ${long}`)).toEqual(["`Zero` One two three four five six"]);
  });
});

describe("a phrase standing in inline code", () => {
  const CLAIM = "no-inline-code-holds-more-than-a-path";

  it("says what inline code is for", async () => {
    expect(await messagesFor(CLAIM, "docs/loose.md")).toEqual([
      "holds a phrase in inline code, where a path, a command or a symbol belongs",
    ]);
  });

  it("leaves a path and a command carrying a flag alone", async () => {
    expect(await messagesFor(CLAIM, "docs/shapes.md")).toEqual([]);
  });

  it("allows as many plain words as the project set, and points at the phrase that holds more", async () => {
    expect(await pointedAt(CLAIM, PAGE, "Say `run it now` or `run it right now` first.\n")).toEqual([
      "`run it right now` first.",
    ]);
  });
});

describe("a link whose text says nothing", () => {
  const CLAIM = "every-link-says-where-it-goes";

  it("quotes the text that stands in for the destination", async () => {
    expect(await messagesFor(CLAIM, "docs/links.md")).toEqual([
      'links as "this page", which says nothing about where it goes',
    ]);
  });

  it("leaves inline code, a fenced block, an image and a link named in code alone", async () => {
    expect(await foundIn(CLAIM, "docs/links.md")).toHaveLength(1);
  });

  it("is found beside inline code, and under the marks around its text", async () => {
    const source = "Run `trueup`, then read [here](/a/) or run `npx`.\n\nRun `trueup`[here](/b/).\n\nRead [**Here.**](/c/)\n";

    expect(await pointedAt(CLAIM, PAGE, source)).toEqual([
      "[here](/a/) or run `npx`.",
      "[here](/b/).",
      "[**Here.**](/c/)",
    ]);
  });
});

describe("a section that explains at length with nothing to look at", () => {
  const CLAIM = "every-long-section-shows-an-example";

  it("counts what the section spends and leaves a block, a list and a table alone", async () => {
    expect(await messagesFor(CLAIM, "docs/sections.md")).toEqual([
      "runs to 30 words with nothing to look at, more than the 20 allowed",
    ]);
  });

  it("counts the project's own prose alone, on a page with no heading too", async () => {
    const twenty = "One two three four five six seven eight nine ten.\nOne two three four five six seven eight nine ten.";

    expect(await messagesFor(CLAIM, PAGE, `${twenty}\n\n> Somebody else said this.\n\n<!-- a note -->\n`)).toEqual([]);
    expect(await messagesFor(CLAIM, PAGE, `${twenty} More.\n`)).toEqual([
      "runs to 21 words with nothing to look at, more than the 20 allowed",
    ]);
  });
});

describe("a text rule that found something", () => {
  it("fails the check, except for a long section, which may have nothing to show", async () => {
    const { claims } = await reportForConfig(join(PROJECT, "trueup.config.ts"));
    const severities = claims
      .filter(({ setting }) => setting === "text")
      .map(({ claim, findings }) => [claim, [...new Set(findings.map(({ severity }) => severity))]]);

    expect(Object.fromEntries(severities)).toEqual({
      "every-text-pattern-matches-a-file": [],
      "no-prose-uses-a-banned-mark": ["error"],
      "no-prose-uses-a-banned-word": ["error"],
      "no-passage-runs-past-its-limit": ["error"],
      "no-inline-code-holds-more-than-a-path": ["error"],
      "every-link-says-where-it-goes": ["error"],
      "every-long-section-shows-an-example": ["warning"],
    });
  });
});

describe("a blockquote", () => {
  it("is passed over, since reproduced words cannot be reworded to suit this project", async () => {
    expect(await messagesFor("no-prose-uses-a-banned-word", "docs/quotes.md")).toEqual([]);
    expect(await messagesFor("no-prose-uses-a-banned-mark", "docs/quotes.md")).toEqual([]);
  });
});

describe("the text settings of a rulebook", () => {
  it("make no claim about a rule that is left out, rather than one that passes", async () => {
    const { claims } = await checkedWith({ files: ["docs/**/*.md"] });

    expect(claims.filter(({ setting }) => setting === "text")).toEqual([
      expect.objectContaining({ claim: "every-text-pattern-matches-a-file", findings: [] }),
    ]);
  });

  it("fail the check for each pattern that matches nothing, beside one that matches", async () => {
    const report = await checkedWith({ files: ["docs/clean.md", "*.md"], strings: ["src/*.ts", "docs/*.md"] });
    const dead = { severity: "error", file: null, start: null };

    expect(findingsIn(report, "every-text-pattern-matches-a-file")).toEqual([
      { ...dead, message: "the pattern *.md under text.files matches no file this check reads" },
      { ...dead, message: "the pattern docs/*.md under text.strings matches no file this check reads" },
    ]);
  });

  it("hold a page to the limit on a sentence or on a paragraph where only that one is set", async () => {
    const source = "One. Two. Three four five six.\n";
    const saidWith = async (limit: { maxSentenceWords?: number; maxParagraphSentences?: number }) =>
      messagesIn(await checkedWith({ files: [PAGE], ...limit }, source), "no-passage-runs-past-its-limit");

    expect(await saidWith({ maxSentenceWords: 3 })).toEqual([
      "runs to 4 words in one sentence, more than the 3 allowed",
    ]);
    expect(await saidWith({ maxParagraphSentences: 2 })).toEqual(["runs to 3 sentences, more than the 2 allowed"]);
  });

  it("read the pages they name, and no other file the project keeps as an asset", async () => {
    const report = await checkedWith({ files: ["docs/clean.md"], words: [{ word: "leverage", instead: "use" }] });

    expect(messagesIn(report, "no-prose-uses-a-banned-word")).toEqual([]);
  });

  it("match a banned word letter for letter, the full stop inside it included", async () => {
    const text = { files: [PAGE], words: [{ word: "node.js", instead: "Node" }] };

    expect(
      messagesIn(await checkedWith(text, "Run node.js, not nodexjs or nodejs.\n"), "no-prose-uses-a-banned-word"),
    ).toEqual(['uses "node.js" where "Node" would do']);
  });

  it("find a banned word that stands on its own in any language, and never inside a longer word", async () => {
    const words = ["e.g.", "tří", "říct", "cafe\u{301}", "pr", "powerful", "-based"];
    const banned = words.map((word) => ({ word, instead: "another" }));
    const wordsIn = async (source: string) => {
      const report = await checkedWith({ files: [PAGE], words: banned }, source);
      return findingsIn(report, "no-prose-uses-a-banned-word").map(({ message }) => message.split('"')[1]);
    };

    expect(await wordsIn("Ask for one, e.g. a page, or two (e.g., both), e.g.\n")).toEqual(["e.g.", "e.g.", "e.g."]);
    expect(await wordsIn("Do tří dnů. Tří! Chci to říct.\n")).toEqual(["tří", "Tří", "říct"]);
    expect(await wordsIn("Neříct, cafe\u{301}s.\n")).toEqual([]);
    expect(await wordsIn("To je príliš, šprt, pr\u{301}, e\u{301}pr, pr_1, 1pr a třítisíc.\n")).toEqual([]);
    expect(await wordsIn("\u{26A1}\u{FE0F}Powerful, 1\u{FE0F}\u{20E3}Powerful\u{B2}.\n")).toEqual(["Powerful", "Powerful"]);
    expect(await wordsIn("これはpowerfulです。powerful한 도구.\n")).toEqual(["powerful", "powerful"]);
    expect(await wordsIn("A rule-based check, e.g.`one`.\n")).toEqual(["e.g.", "-based"]);
  });

  it("find a banned phrase that runs over a line, and print it on one line", async () => {
    const text = { files: [PAGE], words: [{ word: "in order to", instead: "to" }] };
    const source = "Do it in\r\norder\nto win.\n\nPut it in order.\n\nTo win, keep it in `one` order to go.\n";

    const report = await checkedWith(text, source);
    expect(findingsIn(report, "no-prose-uses-a-banned-word")).toEqual([
      expect.objectContaining({ message: 'uses "in order to" where "to" would do', start: source.indexOf("in\r\norder") }),
    ]);
  });

  it("find a banned word that stands directly beside a link, inline code, a comment or an emphasis mark", async () => {
    const text = { files: [PAGE], words: [{ word: "leverage", instead: "use" }] };
    const page = [
      "Read the [guide to leverage](/a/) and [Leverage][ref].",
      "Then LEVERAGE`one` it, `two`leverage it, or leveragE<!-- note --> it.",
      "Now _leverage_ it, __Leverage__ it and *leverage* it.",
      "Not my__leverage, 1_leverage, leverage_1, leverage__it or leverage2.",
    ].join("\n\n");

    const report = await checkedWith(text, `${page}\n`);
    expect(
      findingsIn(report, "no-prose-uses-a-banned-word").map(({ message }) => message.split('"')[1]),
    ).toEqual(["leverage", "Leverage", "LEVERAGE", "leverage", "leveragE", "leverage", "Leverage", "leverage"]);
  });
});
