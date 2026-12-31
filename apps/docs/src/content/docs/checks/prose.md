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

```yaml
text:
  files: [docs/**/*.md]
  marks: ["—", "–", "--"]
  maxSentenceWords: 30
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

The section claim only warns, because a section can genuinely have nothing to show. Every other claim fails the run.

Please do not raise a limit until the page passes. The number is the only thing that asks for the split.

## When to turn it on

Turn it on when readers outside your team will see a guide in your repository, and an agent is one of its writers. A README, a changelog and a documentation site all qualify. Notes nobody reads twice do not.

Start with marks and words, which are exact and cheap to fix. Add the length limits next, and expect a backlog. [Record what stands in the baseline](/agents/baseline/), and let the number hold from there.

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
…
```

The first line under each metric is where you are now. The second is what each percentile would cost you. Here a cap of 30 words reports nothing, and tightening it to 25 would report 122 sentences. That ninety fifth percentile is a good place to start.

When a metric shows 0 measured, its check is on and has nothing to look at. Look at the patterns under files then.

### The word list

The list takes the plainer word beside the one it replaces, so the finding can say what to write instead:

```yaml
text:
  files: [docs/**/*.md]
  words:
    - word: leverage
      instead: use
    - word: utilize
      instead: use
```

A word is found in any letter case, and only where it stands on its own. So leverages and leveraged each need an entry. Write an abbreviation with its full stops, as in `e.g.`, and a phrase of several words as one entry.

### Commands in inline code

The inline code check counts plain lowercase words. A slash, a dot or a dash marks a word as code, so most commands pass. If you write many commands made only of plain words, raise the limit or leave that key out.

## What gets read

The patterns under files name your pages, and only the prose in them is judged. A fenced code block, a table, a blockquote and the frontmatter are passed over. A banned mark or word is also passed over inside inline code, in a bare URL and in the target of a link.

Two more keys widen what is read. One adds [the comments in your code](#the-comments-in-your-code), and the other adds [the prose inside your code](#the-prose-inside-your-code).

### A pattern that matches nothing

A folder gets renamed, or the include setting leaves it out, and from then on there is no page to read. Every rule you switched on would pass without having looked at anything. So a pattern that matches no file is an error of its own:

```
every-text-pattern-matches-a-file           1 error
    the pattern docs/**/*.md under text.files matches no file this check reads
```

Often the folder is missing from include. Add it there, or leave include out so the whole project is read. Please do not delete the pattern while the pages are still there. The error goes away, and the pages stay unread.

### Leaving a folder out

Some pages are not ready for these rules, a folder of drafts for example. Two patterns together read everything in docs but that folder:

```yaml
text:
  files: [docs/*.md, docs/!(drafts)/**/*.md]
  marks: ["—"]
```

The first one reads the pages that sit directly in docs. The second reads every folder inside it except drafts, because the exclamation mark stands in front of a group in round brackets.

### The comments in your code

One key puts the claims you switched on over the comments in your code as well:

```yaml
text:
  files: [docs/**/*.md]
  comments: true
  marks: ["—"]
  words:
    - word: leverage
      instead: use
```

The claim about long sections is left out, because a comment has no sections.

Each comment is read on its own, so two comment lines in a row are two passages. A long sentence spread over both is counted in halves and can pass.

### The prose inside your code

An error message is read by a person too, and it lives in a string rather than a page. Name the modules holding such texts:

```yaml
text:
  files: [docs/**/*.md]
  strings: [src/messages/**]
  marks: ["—"]
  words:
    - word: leverage
      instead: use
```

Name those modules rather than the whole tree. The layout of your own output reads as prose too, and you probably do not want a separator judged as punctuation.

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

A template carrying a value is fine, since the value is blanked and the sentence around it is judged.
