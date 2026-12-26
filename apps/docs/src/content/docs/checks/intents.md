---
title: What a feature promises
description: Promises about a feature, written as plain sentences, each one tied to the tests that passed for it.
---

An intent file says in plain sentences what a feature must do. The intents command then shows which of those sentences have a passing test behind them.

A green test run cannot tell you that. A test that was skipped, or never written, turns nothing red. This command starts from the promise and asks what stands behind it.

It works without a rulebook, so you can use it in a project that has no zones yet. It does need git and [Vitest](https://vitest.dev) 5 or newer.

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

A claim here is a sentence you write about your feature. The claims on the other pages are sentences trueup itself holds about the shape of your code, so the two never mix.

| key | what it holds |
|---|---|
| `intent` | a short name for the feature, which your tests will use |
| `goal` | one sentence on what the feature is for |
| `about` | optional, a few sentences for [someone new to the feature](#explaining-it-to-someone-new) |
| `covers` | where its code lives, as paths or globs from the root of the repository |
| `claims` | the promises, each with an `id`, the sentence it `says`, and the kind of `check` it needs |

There are two kinds of check. A test can prove most promises. A few need a person to look and decide, such as whether a message is clear, and those are listed without ever counting as a pass.

Every claim must name its kind, and a key the file cannot hold is an error. So is a covered path that matches no file, as soon as a test names one of the claims. Until then the code may still be missing.

To leave a file out of the covered paths, put an exclamation mark in front of round brackets:

```yaml
covers: ["src/checkout/!(legacy).ts"]
```

A mark in front of a whole pattern is refused in a longer list. It would take in every other file of the project.

Once you have many features, you can sort the files into folders under `.intents`, as deep as you like:

```
.intents/auth/sign-in.yaml
.intents/dashboard/overview.yaml
```

The folders are only there to keep the files in order. A test uses the name written under `intent`, so you can move a file without touching a test. That name must be unique across all the folders.

## Explaining it to someone new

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

The command cannot tell whether an explanation makes sense. To find out, give what it prints to someone who does not know the feature, or to an agent in a new session. Ask them to explain the feature back to you and to list what they had to guess. Those guesses are what to write down next.

## Naming a claim in a test

Put the intent and the claim in square brackets, anywhere in the title of the test:

```ts
// test/checkout.test.ts
it("[checkout/discount-once] takes a code off once when it is entered twice", () => {
  expect(total([20, 10], ["WINTER", "WINTER"])).toBe(25);
});
```

Several tests may name the same claim, and then all of them have to pass.

Names joined by a slash, inside square brackets, are always read as a claim. When no intent holds that claim it is an error, so a typing mistake cannot hide a promise. The folder of the intent file is not part of the name, so a title that includes it is an error too.

## Recording a test run

The command lives in a package of its own, which adds it to trueup. You need both:

```sh
npm install --save-dev @vismek-solutions/trueup @vismek-solutions/trueup-intents
```

The second package brings a Vitest reporter, which writes down how each test really went. Add it beside the reporter you already use:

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

The requireAssertions setting makes Vitest fail a test that never calls expect. A pass recorded without it may come from an empty test, so it does not count here.

Every run replaces the results file, so add it to your .gitignore.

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

Some runs cannot be trusted at all. When a run was stopped early, had errors outside any test or recorded no test, the command fails and no claim passes.

## When the code moves on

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

The comparison covers the test file and everything under the paths in covers. Please keep those paths wide enough to hold all of the feature's code. A narrow list makes the command quieter without making the feature any safer. When somebody makes the list narrower later, [the compare command](#noticing-when-a-promise-changes) reports it.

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

Differences from 49dddf9: 2.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.
```

The command fails on any of these:

- **A claim changed.** It was reworded or removed, or it moved between a test and a person.
- **A goal was reworded.** The goal says what the claims are for, so it counts like a claim.
- **An intent covers less of the code.** Its covers list leaves out a file it held before, or files that somebody may add to the same folder later. A change to such a file would no longer make an old pass out of date.
- **A word means something else.** A claim uses a word that `terms.yaml` explains in another way than before.
- **Fewer tests name a claim.** One was deleted, or the claim was taken out of its title.
- **A Vitest settings file changed.** It can leave tests out, or alter how their results are written down.

New claims are listed for you to read, and they never fail the command. You can also move an intent file or a test to another folder without an error. The same goes for the code of a feature, when its covers list moves along.

An error does not mean that the change is wrong. Promises do change, and the command makes sure that somebody decides it. Please do not put the claim into the title of an unrelated test to bring the number back. The error goes away, and so does the only sign that a promise lost its test.

### Running it on every pull request

Give the command a job of its own, so that a red result always means the same thing:

```yaml
# .github/workflows/promises.yml
name: promises
on: pull_request

jobs:
  compare:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 2
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - run: npx trueup intents compare --since=HEAD^1
```

GitHub checks a pull request out as a merge commit, and its first parent is your main branch. A depth of 2 brings that parent along. On another build server, fetch the main branch with its history and name it instead. When the commit is missing, the command fails and says so.

### Who may approve a change

No program can tell whether a new sentence is weaker than the old one, so the command leaves that to you. Agree beforehand who decides what. Then the agent or person who made the change never has to pick. Here is a table to start from:

| what changes | who approves it |
|---|---|
| the code, while every promise stays as it was | whoever writes it, an agent included |
| a claim is added, and nothing else is different | a second agent or person, who has not heard the first one's opinion |
| a goal is set, or the command reports an error | the person who decides about the feature |
| something that cannot be undone and could hurt others | two people |

Anything the table leaves out goes to the person who decides about the feature.

Once they agree, merge while the job is still red. The next pull request is compared with the new main branch, so the job is green again. On GitHub, a ruleset can require the job and name the few people who may merge without it.

## What it cannot tell you

- **Whether a test really checks its sentence.** The command knows that a test passed, and it cannot know that the test asks the right question. The claim and the test title are printed together so that you can compare them, and the last line reminds you every time.
- **Whether something outside the covered paths changed.** A shared helper can break a promise without being noticed. Running the tests and the command one after the other in the same job closes that gap.
- **Whether a file left the covered paths.** When a file moves out and the covers list stays the same, the old pass goes out of date once. After the next test run, changes to that file go unnoticed. Add its new place to the list in the same change.
- **Whether somebody edited the results.** They are a plain file. Trust the ones your build server recorded over a file from another machine.
- **Whether a changed test still asks the same.** The comparison counts the places in your code that name a claim, comments included. A test rewritten to check less goes unnoticed, so read the changed tests yourself.
- **Whether the comparison itself was changed.** A pull request can edit the workflow that runs it, or a file that your Vitest settings load. Read those changes with the same care.
- **Who approved a change.** The command records no approval. The pull request is the place to write it down.

The command reads one results file. In a workspace, record a single Vitest run that holds every test naming a claim.

## Looking up one feature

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

Nothing here mentions a refund, so that term stays out. Leave the name out to see every feature. For a script, add the json flag to check, and the whole answer comes back in one object.
