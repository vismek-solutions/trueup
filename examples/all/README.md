# A small shop with a rulebook and promises

This project uses everything trueup offers. The rulebook keeps the parts of the code apart, and the promises say what the shop must do for its customers.

Is this your first look? Start with the [config demo](https://github.com/vismek-solutions/trueup/tree/main/examples/config) or the [intents demo](https://github.com/vismek-solutions/trueup/tree/main/examples/intents). Each explains one half of this project.

## Start it

The shop is a project of its own and installs trueup from npm. Copy it out of this repository first, because the promises are read from the root of a git repository:

```sh
git clone https://github.com/vismek-solutions/trueup.git
cp -r trueup/examples/all shop
cd shop
git init --initial-branch=main
npm install
git add --all
git commit --message "Start"
```

## The four commands

| command | the question it answers |
|---|---|
| `npm run check` | does every part of the code use only what it may use? |
| `npm test` | do the tests pass? |
| `npm run promises` | which promises have a passing test behind them? |
| `npm run compare` | does a promise differ from the one on main? |

Run the tests before you ask for the promises, because the answer comes from the last test run. Both experiments from the other two demos work here too.

## What the two halves share

The rulebook here has two zones more than the one in the config demo. One holds the tests, and the other holds the settings of Vitest:

```yaml
  - name: tests
    patterns: [test/**]
    role: tests
  - name: tooling
    patterns: [vitest.config.ts]
    role: wiring
```

Every file needs a zone, so a new folder is an error until you say what it is for.

## Use it in your own project

[Getting started](https://vismek-solutions.github.io/trueup/start/getting-started/) writes the first rulebook for you. Add [the promises](https://vismek-solutions.github.io/trueup/checks/intents/) once the rulebook stands, one feature at a time.
