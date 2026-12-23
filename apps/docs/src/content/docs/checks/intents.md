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

Every claim must name its kind, and a key the file cannot hold is an error. So is a covered path that matches no file.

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

A claim without a test does not fail the command, so you can write the promises before the tests exist. The [exit codes](/start/reports/#exit-codes) are the ones every trueup command uses.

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

The comparison covers the test file and everything under the paths in covers. Please keep those paths wide enough to hold all of the feature's code. A narrow list makes the command quieter without making the feature any safer.

## What it cannot tell you

- **Whether a test really checks its sentence.** The command knows that a test passed, and it cannot know that the test asks the right question. The claim and the test title are printed together so that you can compare them, and the last line reminds you every time.
- **Whether something outside the covered paths changed.** A shared helper can break a promise without being noticed. Running the tests and the command one after the other in the same job closes that gap.
- **Whether somebody edited the results.** They are a plain file. Trust the ones your build server recorded over a file from another machine.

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
