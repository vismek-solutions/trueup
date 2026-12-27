---
title: What a feature promises
description: Promises about a feature, written as plain sentences, each one tied to the tests that passed for it.
---

An intent file says in plain sentences what a feature must do. The intents command then shows which of those sentences have a passing test behind them.

A green test run cannot tell you that. A test that was skipped, or never written, turns nothing red.

The command lives in a package of its own, which adds it to trueup. You need both, together with git and [Vitest](https://vitest.dev) 5 or newer:

```sh
npm install --save-dev @vismek-solutions/trueup @vismek-solutions/trueup-intents
```

It works without a rulebook, so you can use it in a project that has no zones yet. There are two halves, and the first is useful alone:

- [Write the promises down](#writing-the-promises-down), name them in your tests and read which ones hold.
- [Compare the promises](#noticing-when-a-promise-changes) on every pull request, so that nobody weakens one unseen.

## Writing the promises down

Write one YAML file for each feature, in a directory called `.intents` at the root of your repository:

```yaml
# .intents/checkout.yaml
intent: checkout
goal: A shopper pays the price they were shown.
covers: ["src/checkout/**"]
claims:
  - id: discount-once
    says: A discount code is taken off once, however often it is entered.
    check: test
  - id: empty-basket
    says: An empty basket cannot be paid for.
    check: test
  - id: clear-refusal
    says: The message for a refused card tells the shopper what to do next.
    check: person
```

A claim here is a sentence you write about your feature. The claims on the other pages are sentences trueup itself holds about the shape of your code.

| key | what it holds |
|---|---|
| `intent` | a short name for the feature, which your tests will use |
| `goal` | one sentence on what the feature is for |
| `about` | optional, a few sentences for [someone new to the feature](#explaining-it-to-someone-new) |
| `covers` | where its code lives, as paths or globs from the root of the repository, wide enough to hold all of it |
| `claims` | the promises, each with an `id`, the sentence it `says`, and the kind of `check` it needs |

A test can prove most promises. A few need a person to look and decide, such as whether a message is clear. Those are listed without ever counting as a pass.

### When an intent file is refused

Every claim must name its kind of check, and a key the file cannot hold is an error. So is a covered path that matches no file, as soon as a test names one of the claims. Until then the code may still be missing.

The name of an intent or a claim can have 100 characters, and a goal or a promise 1,000. A sentence longer than that often holds two promises, so split it. Background belongs under `about`, which has no limit.

### Leaving a file out of the covered paths

Put an exclamation mark in front of round brackets:

```yaml
covers: ["src/checkout/!(legacy).ts"]
```

Beside other patterns, a mark [in front of a whole pattern](/concepts/zones/#leaving-files-out-of-a-zone) is refused.

### Sorting many files into folders

Once you have many features, you can sort the files into folders under `.intents`, as deep as you like:

```
.intents/auth/sign-in.yaml
.intents/dashboard/overview.yaml
```

A test uses the name written under `intent`, so you can move a file without touching a test. That name must be unique across all the folders.

### Explaining it to someone new

People will read your promises who have never seen the feature. Two optional additions help them follow.

The first is a description in the intent file, under `about`. Say what situation the feature deals with and why it exists:

```yaml
# .intents/checkout.yaml
intent: checkout
goal: A shopper pays the price they were shown.
about: >
  The basket page shows a total before the shopper pays. This feature makes sure
  that the card is charged that same total, whatever happens in between.
```

The second is one list of terms for the whole project, in a file called `terms.yaml` directly under `.intents`. Write each word with a sentence on what it means:

```yaml
# .intents/terms.yaml
basket: The things a shopper has picked and not paid for yet.
discount code: A word the shopper types in to pay less.
refund: Money that goes back to the shopper after a return.
```

Every intent shares this list, so a word means the same thing in all of them. A word without a sentence is an error, and so is a word explained twice.

The [show command](#looking-up-one-feature) prints the description, then the terms the feature uses. A longer form of a word counts too, so a promise about baskets brings up the entry for basket.

## Naming a claim in a test

Put the intent and the claim in square brackets, anywhere in the title of the test:

```ts
// test/checkout.test.ts
it("[checkout/discount-once] takes a code off once when it is entered twice", () => {
  expect(total([20, 10], ["WINTER", "WINTER"])).toBe(25);
});
```

Several tests may name the same claim, and then all of them have to pass.

Names joined by a slash, inside square brackets, are always read as a claim. When no intent holds that claim, the [check command](#reading-the-answer) ends with an error, so a typing mistake cannot hide a promise. It finds the name in a recorded test run, which the next section sets up. The [compare command](#noticing-when-a-promise-changes) does not look for such a name and cannot replace that check.

## Recording a test run

The package brings a Vitest reporter, which writes down how each test really went. Add it beside the reporter you already use:

```ts
// vitest.config.ts
import IntentsReporter from "@vismek-solutions/trueup-intents/reporter";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    reporters: ["default", new IntentsReporter({ outputFile: ".trueup-intents.json" })],
  },
});
```

The requireAssertions setting makes Vitest fail a test that never calls expect. A pass recorded without it does not count here, because it may come from an empty test.

Every run replaces the results file, so add it to your .gitignore.

The reporter reads your project through git. Where git cannot do that, such as in a copy without its repository, your tests still run. The reporter then removes the old results file and says why it recorded nothing.

### In a workspace

The command reads one results file. Record a single Vitest run that holds every test naming a claim.

## Reading the answer

Run your tests, then ask:

```sh
npx vitest run
npx trueup intents check --results=.trueup-intents.json
```

```
checkout
A shopper pays the price they were shown.

  passes      discount-once: A discount code is taken off once, however often it is entered.
              test/checkout.test.ts
                [checkout/discount-once] takes a code off once when it is entered twice

  no test     empty-basket: An empty basket cannot be paid for.
                no test names this claim
                fix: write a test with [checkout/empty-basket] in its title

  not signed  clear-refusal: The message for a refused card tells the shopper what to do next.
                a person has to judge this claim, and signing is not supported yet

1 of 3 claims pass. Nobody has checked whether the tests match the claims.
```

Each claim gets one status. When several tests name it, the worst of them decides.

| status | what it means | fails the command |
|---|---|---|
| `passes` | every test that names the claim ran and passed on the first try | no |
| `fails` | a test failed, a hook around it failed, or the test is marked to fail | yes |
| `not run` | a test was skipped or left out, its file did not load, or the code changed after the run | yes |
| `unstable` | a test failed first and passed when it was tried again | yes |
| `no test` | no test names the claim | no |
| `not signed` | a person has to judge the claim | no |

A claim without a test does not fail the command, so you can write the promises before the tests and the code exist. The [exit codes](/start/reports/#exit-codes) are the ones every trueup command uses.

### When a run cannot be trusted

When a run was stopped early, had errors outside any test or recorded no test, the command fails and no claim passes.

### When the code moves on

A pass belongs to the code it was recorded on. Here somebody changed the discount after the tests ran:

```
checkout
A shopper pays the price they were shown.

  not run     discount-once: A discount code is taken off once, however often it is entered.
              test/checkout.test.ts
                [checkout/discount-once] takes a code off once when it is entered twice
                src/checkout/total.ts is not the same as when this test ran
                fix: run the tests again

  no test     empty-basket: An empty basket cannot be paid for.
                no test names this claim
                fix: write a test with [checkout/empty-basket] in its title

  not signed  clear-refusal: The message for a refused card tells the shopper what to do next.
                a person has to judge this claim, and signing is not supported yet

0 of 3 claims pass. Nobody has checked whether the tests match the claims.
```

The command looks at the test file and at everything under the paths in covers. A narrow list makes it quieter without making the feature any safer.

### Looking up one feature

To read the promises without judging a run, use show. It never fails because of a claim, and the results are optional:

```sh
npx trueup intents show checkout --results=.trueup-intents.json
```

```
checkout
A shopper pays the price they were shown.

The basket page shows a total before the shopper pays. This feature makes sure that the card is charged that same total, whatever happens in between.

  passes      discount-once: A discount code is taken off once, however often it is entered.
  no test     empty-basket: An empty basket cannot be paid for.
  not signed  clear-refusal: The message for a refused card tells the shopper what to do next.

terms
  basket: The things a shopper has picked and not paid for yet.
  discount code: A word the shopper types in to pay less.
```

The list of terms explains a refund too, and no promise here mentions one, so that term stays out. Leave the name out to see every feature.

Without results, the command cannot know how a test went. Every claim with a test then shows as not run, and a note at the end says why.

Sometimes a claim shows no test although you wrote one. A typing mistake in the title is the usual reason, and the command points at it:

```
checkout
A shopper pays the price they were shown.

  no test     discount-once: A discount code is taken off once, however often it is entered.
  no test     empty-basket: An empty basket cannot be paid for.
  not signed  clear-refusal: The message for a refused card tells the shopper what to do next.

These files name a claim that no intent holds, so a test title may hold a typing mistake.
  test/checkout.test.ts: [checkout/discount-onec]
```

It lists a name only when its intent or its claim matches a promise that has no test. The check command finds every wrong name.

### Reading it from a script

Add the json flag to check, and the whole answer comes back in one object.

## What it cannot tell you

The command knows that a test passed. It cannot know that the test asks the right question. The claim and the test title are printed together so that you can compare them.

### Changes that a pass does not notice

- **Something outside the covered paths changed.** A shared helper can break a promise without being noticed. Running the tests and the command one after the other in the same job closes that gap.
- **A file left the covered paths.** When a file moves out and the covers list stays the same, the old pass goes out of date once. After the next test run, changes to that file go unnoticed. Add its new place to the list in the same change.
- **Somebody edited the results.** They are a plain file. Trust the ones your build server recorded over a file from another machine.

## Noticing when a promise changes

A failing promise can be made to pass without fixing anything. Somebody softens the sentence or deletes the test, and the check command has nothing left to complain about. The compare command looks for that:

```sh
npx trueup intents compare --since=origin/main
```

It puts your promises beside the ones at the commit your work started from. Here somebody shortened one promise, dropped the test of another and added a third:

```
error  [checkout/discount-once]
       this claim says something else
       was: A discount code is taken off once, however often it is entered.
       now: A discount code is taken off the price.

error  [checkout/empty-basket]
       fewer tests name this claim
       was: 1
       now: 0

added  [checkout/free-delivery]
       A basket over 50 euros is delivered for free.
       found no test that names this claim

Differences from 376ce4c: 2.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.
```

An error does not mean that the change is wrong. Promises do change, and the command makes sure that somebody decides it. Once that person agrees, merge while the job is still red. The next pull request is compared with the new main branch, so the job is green again.

The last line under the added promise is a hint, not an error. Its test may still be missing, or the title may hold a typing mistake. It can also be an old promise under a new name, whose test still carries the old one.

Please do not put the claim into the title of an unrelated test to bring the number back. The error goes away, and so does the only sign that a promise lost its test.

### What makes the command fail

- **A claim changed.** It was reworded or removed, or it moved between a test and a person.
- **A goal was reworded.** The goal says what the claims are for, so it counts like a claim.
- **An intent covers less of the code.** Its covers list leaves out a file it held before, or files that somebody may add to the same folder later. A change to such a file would no longer make an old pass out of date.
- **A word means something else.** A claim or a goal uses a word that `terms.yaml` explains in another way than before.
- **Fewer tests name a claim.** One was deleted, or the claim was taken out of its title.
- **A Vitest settings file changed.** It can leave tests out, or alter how their results are written down. The change that brings your first claims is the exception. No older claim needs protection there, so you can add the reporter in the same change.

For a settings file, the command prints the lines that are gone and the new ones. Here one new line leaves out the tests of a whole feature:

```
error  vitest.config.ts
       this file is not the same, and Vitest can take its settings from it
       now: exclude: ["test/checkout/**"],

Differences from 18c953d: 1.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.
```

Vitest also reads its settings from a Vite config, so a file such as `vite.config.ts` counts too. The command compares the whole file, because a plugin or an alias can change what a test runs. A new port for the dev server is therefore reported as well. The printed lines show quickly that such a change is harmless.

A new claim never fails the command. Neither does moving an intent file or a test to another folder, nor moving the code of a feature when its covers list moves along.

A new intent passes as well. Nobody may have agreed to its goal yet, so the command adds a hint to show it to the person who decides about the feature.

### Running it on every pull request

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
- **The job also runs on the type `edited`.** GitHub sends it when somebody gives a pull request another target, and leaves it out unless you ask for it. A green result for the old target would otherwise still count for main.
- **A depth of 0 fetches the whole history.** The command looks for the commit where your work left main. On another build server, fetch main with its history too.

The command fails when it cannot tell which version to compare with, and says what to do:

- **The commit is missing.** Build servers often fetch the last commit only.
- **Git knows the name more than once.** A tag called `main` beside your main branch is an example. Git would take the tag, so a tag could hide a changed promise.
- **Your branch and main have several commits in common that count as the start of your work.** This comes from branches that were merged into each other. Merge main into your branch, and one is left.

You will sometimes want to merge while the job is red, because somebody agreed to the change. Where that is possible depends on your host:

- **On GitHub**, a ruleset can require the job and name the few people who may merge without it.
- **On GitLab**, the setting named Pipelines must succeed has no such list. While it is on, nobody can merge past a red job, and that includes the person who agreed. A maintainer can switch it off for this one merge and on again right after.

### Reading the comparison from a script

A build step or another tool can read the comparison as one JSON object. Add the json flag:

```sh
npx trueup intents compare --since=origin/main --json
```

Here somebody shortened the only promise of a small project and changed its Vitest settings:

```json
{
  "version": 1,
  "trueupRelease": "0.19.0",
  "compared": true,
  "commit": "271dc1218b62182a50d18986d5276a104f2ac814",
  "differences": [
    {
      "kind": "reworded",
      "intent": "checkout",
      "claim": "discount-once",
      "was": "A discount code is taken off once, however often it is entered.",
      "now": "A discount code is taken off the price."
    },
    {
      "kind": "settings-changed",
      "file": "vitest.config.ts",
      "was": "bb118465cf9cf4338c7423ec48e6a4f49d39fcc5",
      "now": "c96fc2b2ac2924218d501d43f6e8f5fb0eafcedb"
    }
  ],
  "added": [],
  "before": [
    {
      "id": "checkout",
      "goal": "A shopper pays the price they were shown.",
      "goalWords": [],
      "claims": [
        {
          "id": "discount-once",
          "says": "A discount code is taken off once, however often it is entered.",
          "check": "test",
          "testCount": 1,
          "words": [
            "discount code"
          ]
        }
      ]
    }
  ],
  "now": [
    {
      "id": "checkout",
      "goal": "A shopper pays the price they were shown.",
      "goalWords": [],
      "claims": [
        {
          "id": "discount-once",
          "says": "A discount code is taken off the price.",
          "check": "test",
          "testCount": 1,
          "words": [
            "discount code"
          ]
        }
      ]
    }
  ],
  "meanings": {
    "before": [
      {
        "word": "discount code",
        "means": "A word the shopper types in to pay less."
      }
    ],
    "now": [
      {
        "word": "discount code",
        "means": "A word the shopper types in to pay less."
      }
    ]
  }
}
```

Each entry of `differences` has a `kind`:

| kind | what it holds |
|---|---|
| `reworded` | the claim, with its old and its new sentence |
| `check-changed` | the claim, with who checked it and who checks it now |
| `removed` | the claim that is gone, with its old sentence |
| `fewer-tests` | the claim, with the number of tests that named it and that name it now |
| `goal-changed` | the intent, with its old and its new goal |
| `covers-less` | the intent, with both lists of covered paths |
| `word-changed` | the word, with both explanations, or null where it had none |
| `settings-changed` | the Vitest settings file, with the id git gives to its old and to its new content, or null where there was no file |

A settings file that got a new name takes two entries, and either of them can come first. The one with the old name holds null under `now`, and the one with the new name holds null under `was`.

The entries of `added` are of the kind `new-intent` or `new-claim`.

The lists `before` and `now` hold every promise at the two commits, also the ones that stayed the same. These fields help you to show one to a person:

| field | what it holds |
|---|---|
| `testCount` | how many places in your code name the claim |
| `words` | the words from `terms.yaml` that the sentence uses, and those that the explanation of such a word uses |
| `goalWords` | the same for the goal |
| `meanings` | what each of these words means, at both commits |

To find out whether a promise is still the same, compare its `says` and its `check`. The fields of the table can change while the promise stays as it was.

Your script may remember which change of a settings file somebody agreed to. Store `was` together with `now` then. Another branch can reach the same new content from a different start, and nobody has looked at that step.

The command still ends with an error when something differs, so your script has to read the output in that case too. It also ends with an error when something has to be repaired first. Look at `compared` to tell the two apart. When it is false, `problems` holds the reasons:

```json
{
  "version": 1,
  "trueupRelease": "0.19.0",
  "compared": false,
  "problems": [
    {
      "file": "origin/main",
      "says": "git finds no commit to compare with",
      "fix": "fetch this commit and its history first, because a build server often fetches one commit only"
    }
  ]
}
```

Most problems leave nothing to compare. A name or a sentence that is too long is different, because the command can still read it. The object then holds `problems` beside all the other fields. Your script can show the differences, and should refuse the change until the text is shorter.

Take care when you send the answer through a pipe. With the shell option `pipefail`, which some build servers set for you, the whole line fails when any command in it does. A difference then stops the step, even though the program behind the pipe accepted it. This form leaves the verdict to that program:

```sh
{ npx trueup intents compare --since=origin/main --json || true; } | your-program
```

It hides every error of the first command. So let your program refuse an empty text, and an answer where `compared` is false.

A later release can add a field or a kind. Please treat a kind your script does not know as a difference, because somebody still has to look at it. The `version` goes up only when a field goes away or gets another meaning. To see which release of `trueup-intents` wrote the answer, read `trueupRelease`. It stands once at the top and goes for every promise in the answer.

### What the comparison cannot see

- **Whether a changed test still asks the same.** The comparison counts the places in your code that name a claim, comments included. It misses a name that a title puts together from parts. A test rewritten to check less goes unnoticed, so read the changed tests yourself.
- **Whether the comparison itself was changed.** A pull request can edit the workflow that runs it, or a file that your Vitest settings load. Read those changes with the same care.
- **Who approved a change.** The command records no approval. The pull request is the place to write it down.
