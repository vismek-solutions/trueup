---
title: How trueup is tested
description: Whether trueup's own tests notice a mistake, and the full report of every mistake that was tried.
---

You rely on trueup to tell you when something in your project broke. So it is fair to ask who would notice when trueup itself breaks. Its tests should, and the two reports on this page show how often they do.

| package | mutation score | every change that was tried |
|---|---|---|
| trueup | ![score](https://img.shields.io/endpoint?url=https%3A%2F%2Fvismek-solutions.github.io%2Ftrueup%2Fmutation-trueup%2Fscore.json) | [the trueup report](/mutation-trueup/) |
| trueup intents | ![score](https://img.shields.io/endpoint?url=https%3A%2F%2Fvismek-solutions.github.io%2Ftrueup%2Fmutation-intents%2Fscore.json) | [the trueup intents report](/mutation-intents/) |

## What the score means

A passing test shows that the code works. It does not show that the test would fail if the code stopped working.

[Stryker](https://stryker-mutator.io) checks that second half. It makes one small mistake in the source, runs the tests, and puts the source back. Then it does the same with the next mistake. A changed copy is called a mutant, and the score is the share of mutants that made a test fail.

Here is one that no test noticed:

```
[Survived] MethodExpression
src/adapters/repository.ts:19:90
-     if (ran.status !== 0) throw new Error(`trueup intents reads the project through git: ${ran.stderr.trim()}`);
+     if (ran.status !== 0) throw new Error(`trueup intents reads the project through git: ${ran.stderr}`);
```

The line starting with a minus is the real code, and the line starting with a plus is the mistake. Without the trim, the message ends in an empty line. The tests check what the message says and never look at how it ends.

## Reading a report

A report opens on the list of source files. Pick a file to see its code, with the mistakes no test noticed underlined. The boxes above the code bring in the others. Pick an underlined place to see the change and the tests that ran it.

| status | what happened |
|---|---|
| Killed | a test failed, so the mistake was noticed |
| Timeout | the tests never finished, which counts as noticed |
| Survived | tests ran the line, and all of them still passed |
| No coverage | no test ran the line |
| Ignored | the change was not tried, because that code runs once while a file loads |

## What the score leaves out

- **Some tests cannot take part.** A few tests start trueup or Vitest as a separate program, and Stryker cannot see what happens in there. Others read files outside the package, and Stryker works on a copy of the package alone. Lines that only those tests reach are listed as unnoticed, although the ordinary test run covers them.
- **Some mistakes change nothing.** Skipping a shortcut gives the same answer a little later, and no test can object to that. A perfect score is therefore not the goal.

## When the score is measured

Stryker runs every night on the main branch. A package that changed since the last run has every mistake tried again, and a package that stayed the same keeps its result.

Trying every mistake takes long, so no pull request waits for it. A gap in the tests can therefore reach the main branch, and the report of the next morning shows it.

The run fails when a score is under the limit set in stryker.config.json, and the older reports stay online. Otherwise the new ones are published with these guides.
