---
title: Prose
description: The guides an agent writes, held to the same standard as its code.
claims:
  - no-prose-uses-a-banned-mark
  - no-prose-uses-a-banned-word
  - no-passage-runs-past-its-limit
  - no-inline-code-holds-more-than-a-path
  - every-link-says-where-it-goes
  - every-long-section-shows-an-example
  - no-prose-is-assembled-from-parts#a-passage-belongs-in-one-string
  - every-text-pattern-matches-a-file#a-pattern-that-matches-nothing
---

An agent writes your guides as well as your code. These checks read the markdown in your project and hold it to rules you declare.

Here is a page an agent has just written:

```md
# Setting up

Install the tool and run it — it reads your config and tells you what is wrong.

The report names the claim, the file and the position, and then it prints the guidance that belongs to that claim so you do not have to go and look the meaning up somewhere else.
```

The dash stands in for a mark the writer never chose, and the second sentence carries two ideas at once. You say so in the config. The files key names the markdown to read, and each key after it turns on a check:

```ts
text: {
  files: ["docs/**/*.md"],
  marks: ["—", "–", "--"],
  maxSentenceWords: 30,
}
```

Now the run says so:

```
no-prose-uses-a-banned-mark                 1 error
    docs/setup.md:3:29  uses "—" where a full stop, a comma, a colon or a joining word would do
    ────────
    A mark the project banned stands in for a pause.

    Do this:
    - Split the sentence where the mark stands, or use a comma, a colon or a joining word.
    - Put a genuine range or a compound word in inline code, which this check does not read.

    Not the fix: swapping one dash for a narrower one.

no-passage-runs-past-its-limit              1 error
    docs/setup.md:5:1  runs to 35 words in one sentence, more than the 30 allowed
    ────────
    A sentence or a paragraph runs past the project's limit.

    Do this:
    - Cut what the sentence does not need, rather than moving it.
    - If you split, keep the joining word, which carries the relation.
    - Break the paragraph where the subject changes, or move the extra sentences into a list.

    Not the fix: raising the limit.
```

## The claims

| claim | what it says | key |
|---|---|---|
| `no-prose-uses-a-banned-mark` | no sentence uses a mark you banned | `marks` |
| `no-prose-uses-a-banned-word` | no sentence uses a word you banned | `words` |
| `no-passage-runs-past-its-limit` | no sentence or paragraph is longer than you allow | `maxSentenceWords`, `maxParagraphSentences` |
| `no-inline-code-holds-more-than-a-path` | inline code holds a path, a command or a symbol, never a phrase | `maxInlineCodeWords` |
| `every-link-says-where-it-goes` | no link hides its destination behind words like here or this page | `links` |
| `every-long-section-shows-an-example` | no section explains at length with nothing to look at | `maxSectionWordsWithoutExample` |
| `no-prose-is-assembled-from-parts` | no passage is built from pieces joined when the code runs | `strings` |
| `every-text-pattern-matches-a-file` | no pattern under `files` or `strings` is dead | on with `text` itself |

The section claim only warns, because a section can genuinely have nothing to show. Every other claim fails the run, and [the guard](/agents/guard/) refuses an edit that breaks one. A dead pattern is the exception. It fails the run and refuses no edit, because the mistake is in your config rather than in a page.

## Fixing one

- **A banned mark.** Split the sentence where the dash stands, or write the mark it needed. A shorter dash leaves the reader with the same guess.
- **A long sentence.** Cut what it does not need. If you split it, keep the joining word, so the reader still sees how the halves belong together.
- **A long paragraph.** Break it where the subject changes, or turn the extra sentences into a list.
- **A phrase in inline code.** Take the backticks off. Inline code is for a path, a command or a symbol, which a terminal can make clickable.
- **A link that says nothing.** Put the destination in the words themselves: the page, the command or the setting. A screen reader can list the links of a page without the sentences around them.
- **A section with nothing to look at.** Show the thing it is about, such as the setting or the report. A block that repeats the sentence beside it clears the warning and helps nobody.

Please do not raise a limit until the page passes. The number is the only thing that asks for the split.

## Setting a limit you can defend

Take the number from your own writing:

```sh
npx trueup text calibrate
```

```
calibration  **/*.md · *.md · **/*.mdx

sentence words                2799 measured
  at 30 (configured) 0 over
  at 22 (p90) 276 over · at 25 (p95) 122 over · at 29 (p99) 18 over · at 30 (max) 0 over

paragraph sentences           1056 measured
  at 5 (configured) 0 over
  at 3 (p90) 99 over · at 4 (p95) 20 over · at 5 (p99) 0 over · at 5 (max) 0 over

inline code words             41 measured
  at 4 (configured) 0 over
  at 2 (p90) 4 over · at 3 (p95) 0 over · at 3 (p99) 0 over · at 3 (max) 0 over

words with nothing to look at 45 measured
  at 200 (configured) 0 over
  at 157 (p90) 4 over · at 173 (p95) 2 over · at 184 (p99) 0 over · at 184 (max) 0 over

A limit taken from a percentile of your own writing is one you can defend.
No study establishes a length threshold, so a number from a style guide has nothing behind it.
```

The first line under each metric is where you are now. The second is what each percentile would cost you. Here a cap of 30 words reports nothing, and tightening it to 25 would report 122 sentences.

### A metric that shows 0 measured

Its check is switched on and has nothing to look at. Look at the patterns under files, or you will believe in a check that reads nothing.

## When to turn it on

Turn it on when readers outside your team will see a guide in your repository, and an agent is one of its writers. A README, a changelog and a documentation site all qualify. Notes nobody reads twice do not.

Start with marks and words, which are exact and cheap to fix. Add the length limits next, and expect a backlog. The ninety fifth percentile of your own sentences is a good place to start. [Record what stands in the baseline](/agents/baseline/), and let the number hold from there.

### The word list

The list takes the plainer word beside the one it replaces, so the finding can say what to write instead:

```ts
words: [
  { word: "leverage", instead: "use" },
  { word: "utilize", instead: "use" },
]
```

A word is found in any letter case, and only where it stands on its own. Accented letters count as letters, so a ban on pr leaves the Slovak word príliš alone. An abbreviation is written with its full stops, as in e.g. or etc. An entry may be a phrase of several words, which is found over a line break too.

### Commands in inline code

The inline code check counts plain lowercase words. A slash, a dot or a dash marks a word as code, so most commands pass. A command made only of plain words is reported once it is longer than your limit. If you write many of those, raise the limit or leave that key out.

## What gets read

The patterns under files name your pages, and only the prose in them is judged. A fenced code block, a table, a blockquote and the frontmatter are passed over.

Two more keys widen what is read. One adds [the comments in your code](#the-comments-in-your-code), and the other adds [the prose inside your code](#the-prose-inside-your-code).

### Inside a paragraph

Three things are blanked before any claim looks: an inline code span, the target half of a link, and a bare URL. The label of a link is prose and stays. So a banned word in a code sample costs you nothing, and the same word in the sentence beside it is reported.

A heading is one passage without its hashes, and a list item is one passage without its bullet.

### A pattern that matches nothing

A folder gets renamed, or the include setting leaves it out, and from then on there is no page to read. Every rule you switched on would pass without having looked at anything. So a pattern that matches no file is an error of its own.

Here the guides sit in a docs folder, while include names only the code:

```ts
include: ["src"],
text: { files: ["docs/**/*.md"], marks: ["—"] },
```

The run says that nothing was read, whatever the pages hold:

```
every-text-pattern-matches-a-file           1 error
    the pattern docs/**/*.md under text.files matches no file this check reads
    ────────
    A pattern in the text settings matches nothing, so the text rules pass without reading what it
    names.

    Do this:
    - Write the pattern from the project root, such as docs/**/*.md.
    - Check that include covers the folder, since a file outside it is never read.
    - Name pages under files, and modules of code under strings.
    - Or delete the pattern.
```

The fix here is to add docs to include, or to leave include out so the whole project is read. Please do not delete the pattern while the pages are still there. The error goes away, and the pages stay unread.

### Leaving a folder out

Some pages are not ready for these rules, a folder of drafts for example. Two patterns together read everything in docs but that folder:

```ts
text: { files: ["docs/*.md", "docs/!(drafts)/**/*.md"], marks: ["—"] },
```

The first one reads the pages that sit directly in docs. The second reads every folder inside it except drafts, because the exclamation mark stands in front of a group in round brackets. Beside other patterns, a mark [in front of a whole pattern](/concepts/zones/#leaving-files-out-of-a-zone) is refused.

### The comments in your code

An agent writes comments as well as pages, and nobody reads a comment until something has already gone wrong. One key puts the claims you switched on over the comments in the code this tool already parses:

```ts
text: {
  files: ["docs/**/*.md"],
  comments: true,
  marks: ["—"],
  words: [{ word: "leverage", instead: "use" }],
}
```

A comment then reports the way a page does:

```
no-prose-uses-a-banned-mark                 1 error
    src/cart.ts:1:30  uses "—" where a full stop, a comma, a colon or a joining word would do

no-prose-uses-a-banned-word                 1 error
    src/cart.ts:1:4  uses "leverage" where "use" would do
```

The position names the word rather than the marker opening the comment. A parser finds the comments rather than a search for slashes, so a marker standing inside a string costs you nothing. The claim about long sections does not apply, because a comment has no sections.

Each comment is read on its own, so two comment lines in a row are two passages. A long sentence spread over both is counted in halves and can pass.

### The prose inside your code

An error message and a piece of guidance are read by a person, and they live in strings rather than pages. Name the modules holding them:

```ts
text: {
  files: ["docs/**/*.md"],
  strings: ["src/messages/**"],
  marks: ["—"],
  words: [{ word: "leverage", instead: "use" }],
}
```

A finding then names the file and the position the string sits at:

```
no-prose-uses-a-banned-mark                 1 error
    src/messages.ts:1:48  uses "—" where a full stop, a comma, a colon or a joining word would do

no-prose-uses-a-banned-word                 1 error
    src/messages.ts:1:22  uses "leverage" where "use" would do

no-prose-is-assembled-from-parts            1 error
    src/messages.ts:3:22  builds a passage from parts, where one whole string would read as the text it is
```

Name the modules rather than the whole tree. The layout of your own output reads as prose too, and you probably do not want a separator judged as punctuation.

A string under four words is passed over. So is one that holds any of these characters, which means a sentence naming a variable with an underscore goes unread:

```
/ \ * { } < > = | $ _ @ # ` [ ]
```

### A passage belongs in one string

Naming modules under strings also turns on a claim of its own. It reports a passage built from parts and joined when the code runs:

```ts
const said = [
  "The report names the file it found the problem in.",
  "",
  "It names the claim as well.",
].join("\n");
```

Nothing can read that as the text a person sees, because the separator is a value the code supplies. Write it whole instead:

```ts
const said = `The report names the file it found the problem in.

It names the claim as well.`;
```

A template carrying a value is fine, since the value is blanked and the sentence around it is judged. A list of templates joined together is reported like a list of plain strings.
