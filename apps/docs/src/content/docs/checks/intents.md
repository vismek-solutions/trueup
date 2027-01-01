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

Update both together, because these guides describe the two at one version. When the versions differ, the command still answers, and a notice names them both.

It works without a rulebook, so you can use it in a project that has no zones yet. Once your promises stand, you can also [compare them on every pull request](/checks/promise-changes/), so that nobody weakens one unseen.

The [intents demo](https://github.com/vismek-solutions/trueup/tree/main/examples/intents) is a small shop with all of this set up. The [combined demo](https://github.com/vismek-solutions/trueup/tree/main/examples/all) adds a rulebook.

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
| `format` | optional, the number of the file format, which is 1 |

A test can prove most promises. A few need a person to look and decide, such as whether a message is clear. Those are listed without ever counting as a pass.

### Explaining it to someone new

People will read your promises who have never seen the feature. Under `about`, say what situation the feature deals with and why it exists.

Words that need explaining go into one list for the whole project, in a file called `terms.yaml` directly under `.intents`:

```yaml
# .intents/terms.yaml
basket: The things a shopper has picked and not paid for yet.
discount code: A word the shopper types in to pay less.
refund: Money that goes back to the shopper after a return.
```

The [show command](#looking-up-one-feature) prints the description, then the terms the feature uses.

### Getting help from your editor

An editor can suggest the keys and mark a mistake while you type. It needs a schema, which is a file that describes the format. In VS Code, install the [YAML extension by Red Hat](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) and put this comment on the first line of an intent file:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/vismek-solutions/trueup/main/packages/schema/schemas/intent.schema.json
```

The commands check a little more than the editor can. Only they notice, for example, that two claims have the same id.

### Leaving a file out of the covered paths

Put an exclamation mark in front of round brackets:

```yaml
covers: ["src/checkout/!(legacy).ts"]
```

### Sorting many files into folders

Folders under `.intents` can go as deep as you like. A test uses the name written under `intent`, so you can move a file without touching a test. That name must be unique across all the folders.

## Naming a claim in a test

Put the intent and the claim in square brackets, anywhere in the title of the test:

```ts
// test/checkout.test.ts
it("[checkout/discount-once] takes a code off once when it is entered twice", () => {
  expect(total([20, 10], ["WINTER", "WINTER"])).toBe(25);
});
```

Write the whole name out. A title put together from parts, such as one that `test.each` fills in, passes the check command, but the [comparison of promises](/checks/promise-changes/) does not find it.

Several tests may name the same claim, and then all of them have to pass. When the title of a test that ran names a claim that no intent holds, the [check command](#reading-the-answer) ends with an error. A typing mistake cannot hide a promise that way.

Keep the name out of other places. The command looks for it in every JavaScript and TypeScript file, because that shows when a test file was left out of the run. So when another file holds the name in a comment, in an example text or in a Playwright test, the claim shows as not run.

### Marking a technical test

Many tests check how the code is built, such as how a price is rounded on the way. They matter to you, and nobody else would notice the detail. Give such a test the name of its feature and the word technical:

```ts
// test/price.test.ts
it("[checkout/technical] rounds a price to whole cents", () => {
  expect(rounded(19.999)).toBe(20);
});
```

One question tells the two kinds apart. Would you want to be asked before this behaviour changes? Then write a promise and name its claim in the test. Everything else is technical.

The commands count these tests under their feature, with how each of them went. A technical test never proves a claim, and it does not fail the command, because Vitest already turns red for it. When a title names a claim as well, the test counts for the claim.

A wrong mark hides a behaviour that nobody promised. So the comparison of promises [shows every new mark](/checks/promise-changes/#looking-at-new-tests) to the person who reviews the change.

No claim can have the id `technical`. A feature that no intent file describes is an error here too, so a typing mistake in its name does not go unnoticed.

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

The requireAssertions setting makes Vitest fail a test that never calls expect. A pass recorded without it does not count here, because it may come from an empty test. The same goes for a test file that switches the setting off for itself.

Every run replaces the results file, so add it to your .gitignore. The command reads one such file.

In a workspace, record a single Vitest run that holds every test naming a claim. Packages that `projects` lists by path do not take over the settings of the root config. Set requireAssertions in the Vitest config of each package, or its claims show as not run.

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

  technical   1 test, 1 passed

1 of 3 tests is not sorted, because it names no claim and no feature. Add --unsorted to list them.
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

A claim without a test does not fail the command, so you can write the promises before the tests and the code exist.

A pass belongs to the code it was recorded on. When the test file or anything under the covered paths changes afterwards, the claim shows as not run until you run the tests again. A narrow list of paths makes the command quieter without making the feature any safer.

### Finding what nobody promised

A test that names neither a claim nor its feature is not sorted yet. It may check something your application does and no intent file mentions. The command counts these tests and does not fail because of them, unless you [ask it to](#requiring-a-mark-on-every-test). To see their titles, ask for the list:

```sh
npx trueup intents check --results=.trueup-intents.json --unsorted
```

The list stands below the claims:

```
Tests that are not sorted:

test/basket.test.ts
  keeps a basket for 30 days

1 of 3 tests is not sorted, because it names no claim and no feature.
1 of 3 claims pass. Nobody has checked whether the tests match the claims.
```

Look for titles that describe something a user would notice, such as the basket kept for 30 days. If you want the application to do that, write it down as a promise and name the claim in the test. [Mark the others as technical](#marking-a-technical-test).

The list holds only tests from the recorded run. Something the application does without any test does not show up here. When a test file did not load, a line below the count names the file, because its tests are missing.

### Requiring a mark on every test

Once all your tests are sorted, you can keep them that way. Add this flag to the command your build server runs:

```sh
npx trueup intents check --results=.trueup-intents.json --fail-unsorted
```

One test without a mark is then enough to fail it. The answer ends with the titles and the way to fix them:

```
Tests that are not sorted:

test/basket.test.ts
  keeps a basket for 30 days

1 of 3 tests is not sorted, because it names no claim and no feature. --fail-unsorted makes this an error.
  fix: put [<intent>/<claim>] in the title, or [<intent>/technical] for a technical test
1 of 3 claims pass. Nobody has checked whether the tests match the claims.
```

A mark in the title of a `describe` counts for every test inside it. A test file that did not load fails the command too, because nobody can see whether its tests are sorted.

A new project can start with the flag. In an older one, sort the existing tests first, because the flag makes no difference between an old test and a new one.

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
  technical   1 test, 1 passed

terms
  basket: The things a shopper has picked and not paid for yet.
  discount code: A word the shopper types in to pay less.
```

The paragraph under the goal is the text from `about`. Leave the name out to see every feature.

To read the titles of the technical tests as well, add the flag for them:

```sh
npx trueup intents show checkout --results=.trueup-intents.json --technical
```

## What it cannot tell you

The command knows that a test passed. It cannot know that the test asks the right question. The claim and the test title are printed together so that you can compare them. An empty test can pass too, when a `beforeEach` around it calls `expect`, because Vitest counts the calls of both together.

A pass also does not notice these changes:

- **Something outside the covered paths changed.** A shared helper can break a promise without being noticed. Running the tests and the command one after the other in the same job closes that gap.
- **A file left the covered paths.** After the next test run, changes to that file go unnoticed. Add its new place to the list in the same change.
- **Somebody edited the results.** They are a plain file. Trust the ones your build server recorded over a file from another machine.
