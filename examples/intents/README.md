# A small shop with promises

This project shows the intents of trueup. An intent file says in plain sentences what a feature must do, and the check shows which sentences have a passing test behind them.

The files are in the folder `.intents`. You commit them with your code. This demo has no rulebook, because the intents work without one.

## Start it

The shop is a project of its own and installs trueup from npm. Copy it out of this repository first, because the promises are read from the root of a git repository:

```sh
git clone https://github.com/vismek-solutions/trueup.git
cp -r trueup/examples/intents shop
cd shop
git init --initial-branch=main
npm install
git add --all
git commit --message "Start"
```

Run the tests, then ask for the promises:

```sh
npm test
npm run promises
```

```
checkout
A shopper pays the price they were shown.

  passes      discount-once: A discount code is taken off once, however often it is entered.
              test/checkout.test.ts
                [checkout/discount-once] takes a code off once when it is entered twice

  passes      empty-basket: An empty basket cannot be paid for.
              test/checkout.test.ts
                [checkout/empty-basket] refuses to add up an empty basket

  not signed  clear-refusal: The message for an empty basket tells the shopper what to do next.
                a person has to judge this claim, and signing is not supported yet

  technical   1 test, 1 passed

1 of 4 tests is not sorted, because it names no claim and no feature. Add --unsorted to list them.
2 of 3 claims pass. Nobody has checked whether the tests match the claims.
```

## Where to look

| file | what it shows |
|---|---|
| `.intents/checkout.yaml` | what the checkout promises |
| `.intents/terms.yaml` | the words in those promises, explained |
| `test/checkout.test.ts` | two tests that name the promise they prove, and one marked as technical |
| `test/shelf.test.ts` | a test that is not sorted, because nobody has promised anything about the shelf |
| `vitest.config.ts` | the reporter that writes down how each test went |

A technical test checks how the code is built. A test that is not sorted is a hint and never an error.

## Break a promise

Let every discount code count, also a repeated one. Change this line in `src/checkout/total.ts`:

```ts
const percent = [...codes].reduce((sum, code) => sum + (PERCENT_OFF.get(code) ?? 0), 0);
```

Run both commands again. The first promise now looks like this, so you read what the shop no longer does:

```
  fails       discount-once: A discount code is taken off once, however often it is entered.
              test/checkout.test.ts
                [checkout/discount-once] takes a code off once when it is entered twice
                this test failed
                fix: correct the error Vitest prints for the test, and do not make the test check less
```

Undo the change before you go on:

```sh
git checkout -- .
```

## Soften a promise

An agent could make a red test go away by changing what was promised. In `.intents/checkout.yaml`, let the first claim say this:

```yaml
says: A discount code is taken off every time it is entered.
```

Compare the promises with the ones on main:

```sh
npm run compare
```

```
error  [checkout/discount-once]
       this claim says something else
       was: A discount code is taken off once, however often it is entered.
       now: A discount code is taken off every time it is entered.
       no test file that names this claim changed, so a pass may still prove only the old sentence

Differences from b7b509c: 1.
Show each one to the person who decides about the feature, and merge only when they agree. Undo the others.
```

Run this command [on every pull request](https://vismek-solutions.github.io/trueup/checks/promise-changes/), and a person decides before a promise changes.

## Use it in your own project

[What a feature promises](https://vismek-solutions.github.io/trueup/checks/intents/) explains every line of these files.

The [combined demo](https://github.com/vismek-solutions/trueup/tree/main/examples/all) shows the same shop with a rulebook as well.
