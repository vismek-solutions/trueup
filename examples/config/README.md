# A small shop with a rulebook

This project shows the config of trueup, which is called the rulebook. It says which part of your code may use which, and the check refuses everything else.

The whole rulebook is one file, `trueup.config.ts`. You commit it with your code.

## Start it

The shop is a project of its own and installs trueup from npm. Copy it out of this repository and start it like any other project:

```sh
git clone https://github.com/vismek-solutions/trueup.git
cp -r trueup/examples/config shop
cd shop
git init --initial-branch=main
npm install
git add --all
git commit --message "Start"
```

Buy a bread with a discount code:

```sh
npm start -- bread WINTER
```

```
on the shelf: bread 3.40
you pay: 3.06
```

## Read the rulebook

The shop has three parts, and the rulebook calls each one a zone:

| zone | what it does | what it may use |
|---|---|---|
| catalog | knows the prices | nothing else |
| shelf | writes the price labels | the catalog |
| checkout | adds up the basket | the catalog |

The file `src/app.ts` puts the parts together, so it may use all of them.

Run the check:

```sh
npm run check
```

It ends with this line:

```
12 claims · 0 errors · 0 warnings
```

## Break it

The checkout must not depend on how a label looks. Put this line at the top of `src/checkout/total.ts`:

```ts
import { labelFor } from "../shelf/label.ts";
```

Run the check again. It fails, and this part of the report says where and what to do:

```
every-import-respects-its-zone-boundary     1 error
    src/checkout/total.ts:1:10  is checkout and may not reach shelf: labelFor from src/shelf/label.ts
    ────────
    Code in one zone reached a symbol declared in a zone it may not reach.

    Do this:
    - Move the code to a zone that may reach the target.
    - Or move what the caller needs to a zone the caller may reach.
    - Run `trueup explain <file>` to see what a file may reach.

    Not the fix: widening the rule so the edge becomes legal.
```

Take the line out again with git:

```sh
git checkout -- .
```

## Use it in your own project

[Getting started](https://vismek-solutions.github.io/trueup/start/getting-started/) writes the first rulebook for you. When an agent writes your code, [the guard](https://vismek-solutions.github.io/trueup/agents/guard/) refuses a bad edit before it is saved.

The [intents demo](https://github.com/vismek-solutions/trueup/tree/main/examples/intents) shows the same shop with promises about what it does.
