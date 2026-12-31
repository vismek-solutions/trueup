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

## What turns each one on

The claims at the top are always on, and they need nothing from you but zones. Every other one waits for what the last column names.

| claim | what it says | turned on by |
|---|---|---|
| [`the-analysis-reached-files`](#why-a-half-blind-run-is-an-error) | the run found files to look at, and could parse each one | always on |
| [`every-import-resolves`](#when-an-import-does-not-resolve) | every import found the file it names | always on |
| [`every-imported-name-is-exported`](#imports-are-checked-by-name) | every name you imported is really in the module it came from | always on |
| [`every-imported-name-is-unambiguous`](#imports-are-checked-by-name) | no name arrives through two different re-export chains | always on |
| [`every-file-belongs-to-a-zone`](/concepts/zones/) | every file is claimed by some zone | always on |
| [`every-zone-has-a-file`](/concepts/zones/) | no zone is empty | always on |
| [`every-zone-pattern-matches-a-file`](/concepts/zones/) | no pattern is dead | always on |
| `every-rule-names-a-declared-zone` | no rule mentions a zone that does not exist | always on |
| [`no-zones-form-a-cycle`](/concepts/boundaries/) | no group of zones depends on itself | always on |
| [`every-import-respects-its-zone-boundary`](/concepts/boundaries/) | every import stays inside the reach its zone was given | `boundaries` |
| [`no-sibling-directory-reaches-another`](/checks/isolation/) | sibling directories stay independent | `isolate` |
| [`no-file-sits-loose-beside-a-group`](/checks/isolation/#files-that-sit-beside-the-group) | the only file sitting beside a group of directories is the one that assembles it | `wiring`, in a rule under `isolate` |
| [`generic-code-names-no-domain-concept`](/checks/seams/) | reusable code stays clear of the words your domain owns | `seams` |
| [`no-directory-holds-too-many-files`](/checks/placement/#directory-size) | no directory has grown past the file count you allow | `maxFilesPerDirectory` |
| [`no-declaration-is-written-twice`](/checks/duplication/) | nothing exists in two copies | `duplication` |
| [`no-value-is-declared-away-from-its-only-consumer`](/checks/placement/) | nothing sits in one zone when a single file in another is its only user | `colocation` |
| [`no-export-exists-only-for-a-test`](/checks/placement/#exports-that-exist-only-for-a-test) | nothing is public only so a test can reach it | `colocation`, and a zone with `role: "tests"` |
| [`no-file-serves-two-readerships`](/checks/placement/#one-file-answering-to-two-audiences) | no file holds two sets of exports whose readers never overlap | `readerships` |
| [`no-test-reaches-an-internal`](/checks/placement/#tests-that-reach-an-internal) | no test is pinned to a split the callers of its subject cannot see | `testInternals` |
| [`no-change-outgrows-its-review`](#how-big-a-change-can-be-reviewed) | no change has grown past the size a person can review | `reviewable` |
| [`every-api-zone-is-exported`](/concepts/monorepos/#the-door-is-written-down-twice) | a package's api zones and its `package.json` exports agree | `members` |
| [`every-grant-has-a-dependency`](/concepts/monorepos/#a-grant-with-no-dependency) | a package reaches only what its `package.json` depends on | `members` |
| [`every-delegated-tool-ran`](/integrations/linters/) | every other analyzer you configured actually ran, with one more claim for each of its categories | `runners` |
| [`every-rule-package-has-the-agreed-version`](/checks/custom-rules/#one-version-of-a-rule-package-for-everybody) | each package of rules is installed in the version you agreed on | `rulePackages`, in a trueup.yaml |
| [`every-baseline-entry-is-still-needed`](/agents/baseline/) | every problem recorded in your baseline is still there | a baseline with entries in it |
| [`no-edit-changes-the-rules-themselves`](/agents/protection/#the-rulebook-goes-through-you) | no agent changes the rulebook, the baseline or the hook settings without you | the guard, as a hook in Claude Code |

The [checks on your prose](/checks/prose/) come with the `text` key and the keys under it:

| claim | what it says | turned on by |
|---|---|---|
| `no-prose-uses-a-banned-mark` | no sentence in your guides uses a mark you banned | `marks` |
| `no-prose-uses-a-banned-word` | no sentence in your guides uses a word you banned | `words` |
| `no-passage-runs-past-its-limit` | no sentence or paragraph is longer than you allow | `maxSentenceWords`, `maxParagraphSentences` |
| `no-inline-code-holds-more-than-a-path` | inline code holds a path, a command or a symbol, never a phrase | `maxInlineCodeWords` |
| `every-link-says-where-it-goes` | no link hides its destination behind words like here or this page | `links` |
| `every-long-section-shows-an-example` | no section explains at length with nothing to look at | `maxSectionWordsWithoutExample` |
| `no-prose-is-assembled-from-parts` | no passage is built from pieces joined when the code runs | `strings` |
| `every-text-pattern-matches-a-file` | no pattern in your text settings is dead | `text` itself |

You can also [write a rule of your own](/checks/custom-rules/) under the `rules` key. It reports under the name you give it.

## When a claim fails

The report says under each claim what to do about its findings. For more, follow the link on the claim's name in the table, or print what the guide says about it in your terminal:

```sh
npx trueup docs no-declaration-is-written-twice
```

### When an import does not resolve

Correct the path in the import, the paths in your tsconfig.json, or the exports of the package it names. A name your build tool supplies has no file to find, so [list it under externals](/concepts/boundaries/#imports-your-build-tool-supplies) instead.

### Imports are checked by name

Two of these claims look past the file an import points at. They ask whether the name you imported is really in it, and whether there is only one. Here is a [barrel](/concepts/boundaries/#why-barrels-break-other-tools) where both modules export a value called price:

```ts
// src/pricing/index.ts
export * from "./net.js";
export * from "./gross.js";
```

When another file imports price from this barrel, nothing says which of the two it means:

```
every-imported-name-is-unambiguous          1 error
    src/checkout/total.ts:1:10  imports price from ../pricing/index.js, which re-exports it from more than one module
```

A file written in CommonJS, or a TypeScript file that exports with an equals sign, is the exception. The analysis cannot list everything such a file exports, so a name imported from it is never reported as missing.

### Why a half-blind run is an error

A check that reports success while enforcing nothing is worse than no check at all, because the gate keeps passing while the thing it guards drifts. So an import that does not resolve or a zone pattern that matches nothing is an error here, never a pass.

### How big a change can be reviewed

A review budget holds the size of a change to what a person can read:

```yaml
reviewable:
  additions: 400
  deletions: 400
  nearing: 0.8
```

The first two numbers are the most added lines and the most removed lines one change may carry. Going over prints a warning, or fails the run once you set the severity to error. The nearing value asks to hear about it sooner, so 0.8 speaks up once four fifths of the budget is gone. Nothing has to be split at that point: finish the step you are on, and land it before the next one.

- **Where it is measured from.** The point where your branch left the base branch, which is main unless you name another under base. Work you have not committed yet counts too.
- **What you can leave out.** Name a lock file or generated output in the except list, rather than raising the numbers.
- **What the baseline does.** Nothing. This claim is never recorded there, because accepting it once would switch the budget off for good.

A part of a generated folder may still be written by hand. Put an exclamation mark in front of that part, in round brackets, and it stays in the count:

```yaml
reviewable:
  additions: 400
  deletions: 400
  except: [generated/!(api)/**]
```

An agent can hear about the size while it works, before it reaches the full check. For that, let [the guard](/agents/guard/) run after each edit too. Add Write and Edit to the matcher under PostToolUse in .claude/settings.json:

```json
"PostToolUse": [
  {
    "matcher": "Write|Edit|Bash|PowerShell",
    "hooks": [{ "type": "command", "command": "npx trueup guard" }]
  }
]
```

The edit goes through, and the agent reads this after it:

```
Nothing is broken, but this is worth knowing before you go on.

no-change-outgrows-its-review
  +340 / -0 against main, nearing the +400 / -400 a review can hold; heaviest: src/checkout/prices.ts +340/-0
```

Use this longer matcher only with a review budget, because the guard then runs twice for every edit, once before it and once after it.
