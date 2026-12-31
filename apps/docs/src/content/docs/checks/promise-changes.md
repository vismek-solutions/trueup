---
title: When a promise changes
description: A comparison on every pull request, so that nobody weakens a promise without somebody deciding it.
---

A failing [promise](/checks/intents/) can be made to pass without fixing anything. Somebody softens the sentence or deletes the test, and the check command has nothing left to complain about. The compare command looks for that:

```sh
npx trueup intents compare --since=origin/main
```

It puts your promises beside the ones at the commit your work started from. Here somebody shortened one promise, dropped the test of another and added a third:

```
error  [checkout/discount-once]
       this claim says something else
       was: A discount code is taken off once, however often it is entered.
       now: A discount code is taken off the price.
       no test file that names this claim changed, so a pass may still prove only the old sentence

error  [checkout/empty-basket]
       fewer tests name this claim
       was: 1
       now: 0

added  [checkout/free-delivery]
       A basket over 50 euros is delivered for free.
       found no test that names this claim, and a name put together from parts is not counted

Differences from 4183e8c: 2.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.
```

An error does not mean that the change is wrong. Promises do change, and the command makes sure that somebody decides it. Once that person agrees, merge while the job is still red. The next pull request is compared with the new main branch, so the job is green again.

The first promise above got a new sentence and kept its old test. The check command still calls it passing, because that test names it and passes. So ask whether the test proves the new sentence too. The hint is not a second error, since a sentence can become clearer without a new test.

Please do not put the claim into the title of an unrelated test to bring the number back. The error goes away, and only a [note about the new line](#looking-at-new-tests) is left to show that the promise lost its test.

## What makes the command fail

- **A claim changed.** It was reworded or removed, or it moved between a test and a person.
- **A goal was reworded.** The goal says what the claims are for, so it counts like a claim.
- **An intent covers less of the code.** Its covers list leaves out a file it held before, or files that somebody may add to the same folder later. A change there would no longer make an old pass out of date.
- **A word means something else.** A claim or a goal uses a word that `terms.yaml` explains in another way than before.
- **Fewer tests name a claim.** One was deleted, or the claim was taken out of its title.
- **A Vitest settings file changed.** It can [leave tests out](#when-a-settings-file-changed), or alter how their results are written down.

A new claim or a new intent never fails the command. Neither does moving an intent file, a test or the code of a feature. When code moves, change the covers list yourself, because the command does not notice a file that left it.

### When a settings file changed

The command prints the lines that are gone and the new ones. Here one new line leaves out the tests of a whole feature:

```
error  vitest.config.ts
       this file is not the same, and Vitest can take its settings from it
       now: exclude: ["test/checkout/**"],

Differences from 18c953d: 1.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.
```

Vitest also reads its settings from a Vite config, so a file such as `vite.config.ts` counts too. The command compares the whole file, because a plugin or an alias can change what a test runs.

## Looking at new tests

Whoever writes a test also decides what it counts for. An unrelated test can carry the name of a promise, and a test your users would care about can be [marked as technical](/checks/intents/#marking-a-technical-test). So the command shows every such line that is new:

```
tests  [checkout/discount-once]
       new or changed lines name this claim, so check that these tests prove it
       test/basket.test.ts: it("[checkout/discount-once] keeps a basket for 30 days", () => {

tests  [checkout/technical]
       new or changed lines mark a technical test, so check that no user would notice what they test
       test/price.test.ts: it("[checkout/technical] rounds a price to whole cents", () => {

No promise differs from b5bd3e6. Nobody has checked whether the tests still ask the same.
```

These notes never fail the command. The first test above says nothing about a discount code, so its title should not name that promise. The second one is what the mark is for.

A line counts as new when no line with the same code was there before, so a test that only moved stays out of the list. A changed title is listed again. When a `describe` carries the name for a whole group, you see that one line and not the tests inside.

## Running it on every pull request

Give the command a job of its own, so that a red result always means the same thing:

```yaml
# .github/workflows/promises.yml
name: promises
on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, edited]

jobs:
  compare:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - run: npx trueup intents compare --since=origin/main
```

Three lines make sure that no change slips past:

- **The command names your main branch.** A pull request can build on another open one. A comparison with that other one would not show a promise that was changed there.
- **The job also runs on the type `edited`.** GitHub sends it when somebody gives a pull request another target. A green result for the old target would otherwise still count for main.
- **A depth of 0 fetches the whole history.** The command looks for the commit where your work left main. On another build server, fetch main with its history too.

### Merging a change somebody agreed to

You will sometimes want to merge while the job is red. Where that is possible depends on your host:

- **On GitHub**, a ruleset can require the job and name the few people who may merge without it.
- **On GitLab**, the setting named Pipelines must succeed has no such list. While it is on, nobody can merge past a red job, and that includes the person who agreed. A maintainer can switch it off for this one merge and on again right after.

### Reading the comparison from a script

A build step or another tool can read the comparison as one JSON object. Add the json flag:

```sh
npx trueup intents compare --since=origin/main --json
```

Here somebody shortened a promise and changed the Vitest settings:

```json
{
  "version": 1,
  "trueupRelease": "0.21.0",
  "compared": true,
  "commit": "2fa116825ff53ff758c02b10fca751248e0269f8",
  "differences": [
    {
      "kind": "reworded",
      "intent": "checkout",
      "claim": "discount-once",
      "was": "A discount code is taken off once, however often it is entered.",
      "now": "A discount code is taken off the price.",
      "testsUnchanged": true
    },
    {
      "kind": "settings-changed",
      "file": "vitest.config.ts",
      "was": "39b1ac6cf8cbb50cac5fece0d6f04baa929405d5",
      "now": "c2895a2ec3d43ed4ee19f3baf230cce9a5933ca6"
    }
  ],
  …
```

Each entry of `differences` has a `kind`:

| kind | what it holds |
|---|---|
| `reworded` | the claim, with its old and its new sentence, and `testsUnchanged`, which is true when a file names the claim and no such file changed |
| `check-changed` | the claim, with who checked it and who checks it now |
| `removed` | the claim that is gone, with its old sentence |
| `fewer-tests` | the claim, with the number of tests that named it and that name it now |
| `goal-changed` | the intent, with its old and its new goal |
| `covers-less` | the intent, with both lists of covered paths |
| `word-changed` | the word, with both explanations, or null where it had none |
| `settings-changed` | the Vitest settings file, with the id git gives to its old and to its new content, or null where there was no file, so a renamed file takes two entries |

A later release can add a kind. Please treat one your script does not know as a difference, because somebody still has to look at it. The `version` goes up only when a field goes away or gets another meaning.

The rest of the object helps you to show a promise to a person:

| field | what it holds |
|---|---|
| `added` | the new intents and claims, as the kinds `new-intent` and `new-claim` |
| `newTests` | the [new lines that name a test](#looking-at-new-tests), as the kind `for-claim` for an old promise or `technical` for the mark, each with the file and the line number of its `places` |
| `before` and `now` | every intent with its claims at the two commits, also the ones that stayed the same |
| `testCount` | beside a claim, how many places in your code name it |
| `words` and `goalWords` | beside a claim and beside a goal, the words from `terms.yaml` that it uses |
| `meanings` | what each of these words means, at both commits |

To find out whether a promise is still the same, compare its `says` and its `check` only. If your script remembers an agreed change of a settings file, store `was` together with `now`. Another branch can reach the same new content from a different start.

The command ends with an error when something differs, and also when it could not compare at all. Then `compared` is false, and `problems` says what to repair. Each problem names its `file`, and its `line` when one line holds the mistake.

Mind this in a pipe. With the shell option `pipefail`, the whole line fails even when your program accepts the difference. This form leaves the verdict to your program:

```sh
{ npx trueup intents compare --since=origin/main --json || true; } | your-program
```

It hides every error of the first command. So let your program refuse an empty text, and an answer where `compared` is false.

## What the comparison cannot see

- **Whether a promise holds.** The command runs no test, and a skipped one still counts. So run the [check command](/checks/intents/#reading-the-answer) in your build too.
- **Whether a changed test still asks the same.** The comparison counts the places in your code that name a claim, comments included. A test rewritten to check less goes unnoticed, so read the changed tests yourself. The same goes for a helper file that a test imports.
- **A name put together from parts.** Write the whole name in the title, or the comparison never sees that test go.
- **Whether the comparison itself was changed.** A pull request can edit the workflow that runs it, or a file that your Vitest settings load. Read those changes with the same care.
- **Who approved a change.** The command records no approval. The pull request is the place to write it down.
