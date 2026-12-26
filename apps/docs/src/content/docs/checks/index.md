---
title: What it checks
description: The full list of what trueup looks for, and what you set up to turn each one on.
claims:
  - the-analysis-reached-files#why-a-half-blind-run-is-an-error
  - every-import-resolves#when-an-import-does-not-resolve
  - every-imported-name-is-exported#imports-are-checked-by-name
  - every-imported-name-is-unambiguous#imports-are-checked-by-name
  - every-rule-names-a-declared-zone
  - no-change-outgrows-its-review#how-big-a-change-can-be-reviewed
---

Everything trueup checks is written as a claim. A claim is one sentence the tool believes about your project, and every run either proves it or disproves it.

Many of the claims talk about zones. A zone is a name you give to a group of files, chosen by where the files sit.

| claim | what it says |
|---|---|
| `the-analysis-reached-files` | the run found files to look at, and could parse each one |
| `every-import-resolves` | every import found the file it names |
| `every-imported-name-is-exported` | every name you imported is really in the module it came from |
| `every-imported-name-is-unambiguous` | no name arrives through two different re-export chains |
| `every-file-belongs-to-a-zone` | every file is claimed by some zone |
| `every-zone-has-a-file` | no zone is empty |
| `every-zone-pattern-matches-a-file` | no pattern is dead |
| `every-rule-names-a-declared-zone` | no rule mentions a zone that does not exist |
| `every-api-zone-is-exported` | a package's api zones and its `package.json` exports agree |
| `every-grant-has-a-dependency` | a package reaches only what its `package.json` depends on |
| `every-import-respects-its-zone-boundary` | every import stays inside the reach its zone was given |
| `no-zones-form-a-cycle` | no group of zones depends on itself |
| `no-sibling-directory-reaches-another` | sibling directories stay independent |
| `generic-code-names-no-domain-concept` | reusable code stays clear of the words your domain owns |
| `no-directory-holds-too-many-files` | no directory has grown past the file count you allow |
| `no-declaration-is-written-twice` | nothing exists in two copies |
| `no-value-is-declared-away-from-its-only-consumer` | nothing sits in one zone when a single file in another is its only user |
| `no-file-serves-two-readerships` | no file holds two sets of exports whose readers never overlap |
| `no-export-exists-only-for-a-test` | nothing is public only so a test can reach it |
| `no-test-reaches-an-internal` | no test is pinned to a split the callers of its subject cannot see |
| `no-file-sits-loose-beside-a-group` | the only file sitting beside a group of directories is the one that assembles it |
| `no-prose-uses-a-banned-mark` | no sentence in your guides uses a mark you banned |
| `no-prose-uses-a-banned-word` | no sentence in your guides uses a word you banned |
| `no-passage-runs-past-its-limit` | no sentence or paragraph is longer than you allow |
| `no-inline-code-holds-more-than-a-path` | inline code holds a path, a command or a symbol, never a phrase |
| `every-link-says-where-it-goes` | no link hides its destination behind words like here or this page |
| `every-long-section-shows-an-example` | no section explains at length with nothing to look at |
| `no-prose-is-assembled-from-parts` | no passage is built from pieces joined when the code runs |
| `every-text-pattern-matches-a-file` | no pattern in your text settings is dead |
| `no-change-outgrows-its-review` | no change has grown past the size a person can review |
| `every-delegated-tool-ran` | every other analyzer you configured actually ran |
| `every-baseline-entry-is-still-needed` | every problem recorded in your baseline is still there |
| `no-edit-changes-the-rules-themselves` | no agent changes the rulebook, the baseline or the hook settings without you |

## What turns each one on

Nine claims are always on, and they need nothing from you but zones. The rest wait until you add a key to your config or set up what the last two rows name.

| what you set up | turns on |
|---|---|
| nothing, always on | [`the-analysis-reached-files`](#why-a-half-blind-run-is-an-error), [`every-import-resolves`](#when-an-import-does-not-resolve), [`every-imported-name-is-exported`](#imports-are-checked-by-name), [`every-imported-name-is-unambiguous`](#imports-are-checked-by-name), [`every-file-belongs-to-a-zone`](/concepts/zones/), [`every-zone-has-a-file`](/concepts/zones/), [`every-zone-pattern-matches-a-file`](/concepts/zones/), `every-rule-names-a-declared-zone` and [`no-zones-form-a-cycle`](/concepts/boundaries/) |
| `boundaries` | [`every-import-respects-its-zone-boundary`](/concepts/boundaries/) |
| `isolate` | [`no-sibling-directory-reaches-another`](/checks/isolation/), and [`no-file-sits-loose-beside-a-group`](/checks/isolation/#files-that-sit-beside-the-group) when a rule also sets `wiring` |
| `seams` | [`generic-code-names-no-domain-concept`](/checks/seams/) |
| `maxFilesPerDirectory` | [`no-directory-holds-too-many-files`](/checks/placement/#directory-size) |
| `duplication` | [`no-declaration-is-written-twice`](/checks/duplication/) |
| `colocation` | [`no-value-is-declared-away-from-its-only-consumer`](/checks/placement/), and [`no-export-exists-only-for-a-test`](/checks/placement/#exports-that-exist-only-for-a-test) when a zone also has `role: "tests"` |
| `readerships` | [`no-file-serves-two-readerships`](/checks/placement/#one-file-answering-to-two-audiences) |
| `testInternals` | [`no-test-reaches-an-internal`](/checks/placement/#tests-that-reach-an-internal) |
| `text` | [`every-text-pattern-matches-a-file`](/checks/prose/#a-pattern-that-matches-nothing), and [one prose claim per key you set under it](/checks/prose/). `comments` widens what those read, and `strings` widens them and adds [`no-prose-is-assembled-from-parts`](/checks/prose/#the-prose-inside-your-code) |
| `reviewable` | [`no-change-outgrows-its-review`](#how-big-a-change-can-be-reviewed) |
| `members` | [`every-api-zone-is-exported`](/concepts/monorepos/#the-door-is-written-down-twice) and [`every-grant-has-a-dependency`](/concepts/monorepos/#a-grant-with-no-dependency), wherever a member's `package.json` says enough to compare |
| `runners` | [`every-delegated-tool-ran`, and one claim per delegated category](/integrations/linters/) |
| `rules` | [whatever you name](/checks/custom-rules/) |
| a baseline with entries in it | [`every-baseline-entry-is-still-needed`](/agents/baseline/) |
| the guard, as a hook in Claude Code | [`no-edit-changes-the-rules-themselves`](/agents/guard/#the-rulebook-goes-through-you) |

## When a claim fails

The report says under each claim what to do about its findings. For more, follow the link on the claim's name in the table, or print what the guide says about it in your terminal:

```sh
npx trueup docs no-declaration-is-written-twice
```

### When an import does not resolve

Correct the path in the import, the paths in your tsconfig.json, or the exports of the package it names. A name your build tool supplies has no file to find, so [list it under externals](/concepts/boundaries/#imports-your-build-tool-supplies) instead.

### Imports are checked by name

Two of these claims look past the file an import points at. They ask whether the name you imported is really in it, and whether there is only one.

Here is a [barrel](/concepts/boundaries/#why-barrels-break-other-tools):

```ts
// src/pricing/index.ts
export * from "./net.js";
export * from "./gross.js";
```

Both of those modules export a value called price, so this import does not say which of the two it means:

```ts
// src/checkout/total.ts
import { price } from "../pricing/index.js";
```

A run that hits a missing name and an ambiguous one reports them like this:

```
every-imported-name-is-exported             1 error
    src/checkout/receipt.ts:1:10  imports formatPrice from ../pricing/net.js, which does not export it
    ────────
    The module resolved but exports no such name.

    Do this:
    - Correct the import, if the name is wrong.
    - Or restore the re-export it used to travel through, if one was removed.

every-imported-name-is-unambiguous          1 error
    src/checkout/total.ts:1:10  imports price from ../pricing/index.js, which re-exports it from more than one module
    ────────
    Two star re-exports supply the same name, so no rule can say where it came from.

    Do this:
    - Export it from one place.
    - Or re-export it by name rather than through a star.
```

A file written in CommonJS is the exception. The analysis cannot list everything such a file exports, so a name imported from it is never reported as missing. The export assignment of TypeScript, an equals sign after the export keyword, is read the same way.

### Why a half-blind run is an error

An import does not resolve, no module exports a name, or a zone pattern matches nothing. Each one means the tool sees less of your project than you think it does.

A check that reports success while enforcing nothing is worse than no check at all, because the gate keeps passing while the thing it guards drifts. So an empty or degraded input is an error here, never a pass. The coverage line at the top of every report is counted from the run itself, not taken from your config.

### How big a change can be reviewed

A review budget holds the size of a change to what a person can read:

```ts
reviewable: { additions: 400, deletions: 400, nearing: 0.8 },
```

The first two numbers are the most added lines and the most removed lines one change may carry. Going over prints a warning, or fails the run once you set the severity to error. The nearing value asks to hear about it sooner, so 0.8 speaks up once four fifths of the budget is gone.

The finding says how many lines were added and removed, and names the three files carrying most of the weight.

- **Where it is measured from.** The point where your branch left the base branch, which is main unless you name another under base.
- **What counts.** Work you have not committed yet counts too, new files included.
- **What you can leave out.** Name a lock file or generated output in the except list, rather than raising the numbers.
- **What the baseline does.** Nothing. This claim is never recorded there, because accepting it once would switch the budget off for good.

A part of a generated folder may still be written by hand. Put an exclamation mark in front of that part, in round brackets, and it stays in the count:

```ts
reviewable: { additions: 400, deletions: 400, except: ["generated/!(api)/**"] },
```
