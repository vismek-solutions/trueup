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
  - no-prose-is-assembled-from-parts
  - every-text-pattern-matches-a-file
---

An agent writes your guides as well as your code. The code has this tool watching it. The prose has a style guide somebody wrote once, and nothing that reads it.

These claims read the markdown in your project and hold it to rules you declare. They run in the same pass as every other check, and the write time guard refuses an edit that breaks one.

Here is a page an agent has just written:

```md
# Setting up

Install the tool and run it — it reads your config and tells you what is wrong.

The report names the claim, the file and the position, and then it prints the guidance that belongs to that claim so you do not have to go and look the meaning up somewhere else.
```

Two things are wrong with it, and neither is a matter of taste. The dash stands in for a mark the writer never chose, so a reader cannot tell whether a full stop or a colon was meant. The second sentence carries two ideas at once.

You say so in the config. The files key names the markdown to read, and every other key turns on one claim:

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

## What gets read

Only the prose. A fenced code block, a table, a blockquote and the frontmatter at the top of a page are all passed over. A command you quote is never judged as a sentence.

Inside a paragraph, three things are blanked before any claim looks: an inline code span, the target half of a link, and a bare URL. The label of a link is prose and stays. That is why a banned word in a code sample costs you nothing, and the same word in a sentence beside it is reported.

Headings and list items are read as passages of their own. A heading is one passage without its hashes, and a list item is one passage without its bullet.

## A pattern that matches nothing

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

## Leaving a folder out

Some pages are not ready for these rules, a folder of drafts for example. Two patterns together read everything in docs but that folder:

```ts
text: { files: ["docs/*.md", "docs/!(drafts)/**/*.md"], marks: ["—"] },
```

The first one reads the pages that sit directly in docs. The second reads every folder below it except drafts, because the exclamation mark stands in front of a group in round brackets.

Please keep the mark away from the front of a whole pattern. There it stands for every other file in the project, so your list would grow instead of shrinking. Beside other patterns the check refuses it, under files and under strings:

```
the rulebook was found but could not be read, so nothing was checked
  /home/you/shop/trueup.config.ts lists `!docs/drafts/**` in text.files. The exclamation mark turns a pattern around, so it would read every other file. To leave a folder out, put the mark in front of a group, as in `docs/!(drafts)/**/*.md`.
  Until it loads, every rule it declares is off, and no run will say so.
```

## The comments in your code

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

The position names the word rather than the marker opening the comment, so a report points at where the prose starts. A parser finds the comments rather than a search for slashes, so a marker standing inside a string costs you nothing.

Each comment is read on its own. Two comment lines in a row are two passages rather than one, because prose does not flow across a marker the way it wraps inside a paragraph. The cost is that a sentence you spread over two comment lines is counted in halves, so a long one can pass. The gain is that a block of short lines with no full stops is not read as one enormous sentence.

## The prose inside your code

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

Name the modules rather than the whole tree. A string holding a path, a glob or a class name is passed over already, and so is anything under four words. The layout of your own output reads as prose by every other measure, though, and you probably do not want a separator judged as punctuation.

That test goes by character. A string holding any one of these is passed over whole, so a sentence that names a variable with an underscore goes unread:

```
/ \ * { } < > = | $ _ @ # ` [ ]
```

### A passage belongs in one string

The last claim above is what makes the others trustworthy. A passage built from parts and joined when the code runs looks like this:

```ts
const said = [
  "The report names the file it found the problem in.",
  "",
  "It names the claim as well.",
].join("\n");
```

Nothing can read that as the text a person sees, because the separator is a value the code supplies. The empty piece is a blank line only once it is joined. Judging the pieces one at a time gives the wrong sentence count and loses the list. Write it whole instead:

```ts
const said = `The report names the file it found the problem in.

It names the claim as well.`;
```

A template carrying a value is fine and stays readable, since the value is blanked and the sentence around it is judged. This claim is about a paragraph split into pieces rather than about interpolation. Pieces written as templates are still pieces, so a list of templates joined together is reported like a list of plain strings.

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

All but the section claim are exact, so they fail the run and the write time guard refuses the edit. Nothing there rests on a threshold tuned until it went quiet. A dead pattern fails the run and refuses no edit, because the error is about your config rather than about a page.

The section claim is different in kind. Every other claim names something the text must not contain, so it can only speak once the words exist. This one says what a section must carry, which is a requirement an agent can meet while writing rather than after. It warns and never refuses an edit, because a section can genuinely have nothing to show.

## Fixing one

For a mark, split the sentence where the dash stands, or put there the mark the sentence actually needed. Please do not swap the em dash for a shorter one. Every mark in your list is off, and the narrower dash reads the same way to somebody who has to guess what it meant.

For a long sentence, cut it at the joining word and give each half a full stop. For a long paragraph, break it where the subject changes, or turn the extra sentences into a list. Raising the number until the page passes is the one fix that leaves you worse off, because the number is the only thing forcing the split.

For a phrase in inline code, take the backticks off and let the words sit in the sentence. Inline code earns its place when a terminal can make the thing clickable, which is true of a path, a command and a symbol, and false of a sentence.

For a link, put the destination in the words themselves: the page, the command or the setting it explains. A screen reader can list a page's links out of context, so text like here or this page leads nowhere. Writing click here to read about seams does not help, because the sentence around the link is not read out with it.

For a section with nothing to look at, show the thing it is about. A section explaining what a zone is can carry one:

```ts
zones: [{ name: "engine", patterns: ["src/engine/**"] }]
```

A block that repeats the sentence beside it clears the warning and helps nobody, which is why this claim never refuses an edit.

Better than fixing one is not writing it. The [session start block](/agents/instructions/) names the files held and every limit in force, so an agent reads the numbers before its first draft rather than meeting them in a refusal.

## Setting a limit you can defend

No study establishes a sentence length. The 20 and 25 words in the technical writing standards cite nothing. The 25 in the GOV.UK guide traces back through its own blog to a magazine article. A number copied from a style guide is a number with nothing behind it.

Take it from your own writing instead:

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

The first line under each metric is where you are now. The second is what each percentile would cost you. Reading the example, a cap of 30 reports nothing today, tightening it to 25 would report 122 sentences, and 29 would report 18.

A metric reading nothing measured is one whose check is switched on with nothing to look at. That is worth seeing, because the alternative is a check you believe is working.

## When to turn it on

Turn it on when a guide in your repo is something a reader outside your team will see, and an agent is one of the people writing it. A README, a changelog and a documentation site all qualify. Notes nobody reads twice do not.

Start with marks and words. Both are exact, both are cheap to fix, and neither has an argument in it. A repo that already writes this way reports nothing on the first run, which is what you want from a rule that holds a line rather than opening a project.

Add the length limits next, and expect a backlog. No study establishes a length threshold, so take the number from your own writing rather than from a style guide. The ninety fifth percentile of your sentences is a defensible place to start. Record what stands in the baseline and let the number hold from there.

The word list takes the plainer word beside the one it replaces, so the finding can say what to write instead:

```ts
words: [
  { word: "leverage", instead: "use" },
  { word: "utilize", instead: "use" },
]
```

A word is found in any letter case, and only where it stands on its own. Accented letters count as letters, so a ban on pr leaves the Slovak word príliš alone. An abbreviation is written with its full stops, as in e.g. or etc. An entry may be a phrase of several words, which is found over a line break too.

One caution on inline code. The check reports a run of plain lowercase words past the limit, and it counts a token carrying a slash, a dot or a dash as code rather than prose. A command of five or more plain words with no flag and no path would be reported. Raise the limit or leave that claim off if you write many of those.
