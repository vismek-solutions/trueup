# trueup

[![build](https://github.com/vismek-solutions/trueup/actions/workflows/build.yml/badge.svg)](https://github.com/vismek-solutions/trueup/actions/workflows/build.yml)
[![npm](https://img.shields.io/npm/v/%40vismek-solutions%2Ftrueup)](https://www.npmjs.com/package/@vismek-solutions/trueup)
[![node](https://img.shields.io/node/v/%40vismek-solutions%2Ftrueup)](https://nodejs.org)
[![mutation score](https://img.shields.io/endpoint?url=https%3A%2F%2Fvismek-solutions.github.io%2Ftrueup%2Fmutation-trueup%2Fscore.json)](https://vismek-solutions.github.io/trueup/reference/testing/)

You decide how the project is built. trueup holds coding agents to it.

Write down the structure of your TypeScript project and what each feature must do. From then on, trueup tells the agent, stops edits that break the structure, and shows which promises have a passing test.

| when | what trueup does |
|---|---|
| before the agent writes | hands it the structure, and what each feature promises |
| while it writes | refuses an edit that breaks the structure |
| after it wrote | checks the whole project, and shows which promises have a passing test |
| before the merge | runs the same checks in your build, and fails it when a rule or a promise is broken |

It reads your source files without running them, works out which file depends on which, and compares that against rules you wrote down. When something breaks a rule, it names the file, says what happened, and says what to do about it.

The promises come in a second package, and [their guide](https://vismek-solutions.github.io/trueup/checks/intents/) shows how to set it up. The rest of this page is about the structure.

[Read the guides](https://vismek-solutions.github.io/trueup/).

## It reads between files, not inside them

A linter reads one file at a time and tells you about that file. A variable nobody uses. A keyword you forgot.

trueup looks at the lines between files instead. Which parts of your project are allowed to know about which other parts. Where a file should live. Whether a folder has quietly turned into a junk drawer. None of that can be seen from inside any single file, which is why the shape of a project drifts for months and nobody notices.

You describe the shape once. Every run after that answers a single question: is this still true?

## Getting started

You need Node 24 or newer.

```sh
npm install --save-dev @vismek-solutions/trueup
```

Let it write a first draft of the rules by reading your folders:

```sh
npx trueup init
```

That draft gives you zones, which are names for groups of files. What it will not guess is which zones may reach which, because a folder layout cannot say which direction the dependencies are meant to run. That part is yours:

```ts
// trueup.config.ts
import { defineConfig } from "@vismek-solutions/trueup";

export default defineConfig({
  zones: [
    { name: "spec", patterns: ["**/*.test.ts"] },
    { name: "components", patterns: ["src/components/**"] },
    { name: "hooks", patterns: ["src/hooks/**"] },
    { name: "api", patterns: ["src/api/**"] },
    { name: "domain", patterns: ["src/domain/**"] },
    { name: "app", patterns: ["src/**"] },
    { name: "server", patterns: ["server/**"] },
  ],
  boundaries: [
    { from: "components", allow: ["hooks", "api"] },
    { from: "hooks", allow: ["api"] },
    { from: "api", allow: [] },
  ],
});
```

Then run it:

```sh
npx trueup
```

Every finding arrives with an explanation of what it means and how to resolve it:

```
every-import-respects-its-zone-boundary     1 error
    src/hooks/useCart.ts:1:10  is hooks and may not reach components: CartRow from src/components/CartRow.tsx
    ────────
    Code in one zone reached a symbol declared in a zone it may not reach. The edge is named by its
    declaring file, so a barrel in between does not excuse it.

    Do this:
    - Move the code to a zone that may reach the target.
    - Or have the target expose what the caller needs through a zone the caller may reach.
    - Run `trueup explain <file>` to see what a file may reach.

    Not the fix: widening the rule so the edge becomes legal.
```

It exits with a failure code whenever there is something to fix, so a CI step needs no extra flags.

## What it checks

Rules you write, in one config file:

- which zones may reach which, anchored on the file where a name is really written, so a barrel in between changes nothing
- sibling directories kept apart by one pattern, so a new one is covered the moment it exists
- reusable code kept clear of the words your domain owns, even when no import connects them
- where a file belongs, judged by who actually reads it
- the same declaration written twice, compared with its name stripped off
- how large a change may grow before nobody can really review it
- the prose you ship, in your guides, your comments and your messages, held to the marks, words and lengths you name
- anything else, as a plain TypeScript function over the resolved project

Checks that need nothing from you but zones:

- every import resolves, and every name you imported is really in the module it came from
- no name arrives ambiguously through two different re-export chains
- every file lands in a zone, no zone is empty, and no pattern is dead
- no group of zones depends on itself

A check that reports success while enforcing nothing is worse than no check at all, so an empty or degraded input is an error here rather than a pass.

## Stopping a bad edit

Claude Code can run a command before it writes a file and cancel the write if that command objects. Put this in .claude/settings.json and the agent gets the refusal as its tool result, with the reason it needs to correct course in the same turn:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      }
    ]
  }
}
```

Nothing lands on disk, and no trip through you is needed. The rules themselves are protected too, because an agent told to make the build pass will widen a rule as readily as fix the code.

A shell command cannot be refused this way. With [a few more entries](https://vismek-solutions.github.io/trueup/agents/guard/#setting-up-the-hook) in the same file, the guard tells you when one changed a rule.

## Almost nobody starts clean

Record what is already there, then hold the line from that point:

```sh
npx trueup --update-baseline
```

A new violation fails the build after that. A recorded one prints as a warning, so nobody forgets the debt is there.

## On a merge request

The report comes out in the format your forge reads, so a finding lands on the line that caused it rather than in a job log nobody opens.

```sh
npx trueup --gitlab
npx trueup --github
```

The first is GitLab Code Quality, the second is SARIF for GitHub code scanning. Both carry the remedy with the finding, and a violation the baseline already accepted arrives ranked below a new one. [Wiring either into a pipeline](https://vismek-solutions.github.io/trueup/start/reports/).

## Full documentation

The guides ship with the package, so you can read them without leaving the terminal and without a browser:

```sh
npx trueup docs
```

That lists every page with a line about each. Name one and it prints in full, and a claim name from a failing run works in the same place:

```sh
npx trueup docs seams
```

The same guides are published at [vismek-solutions.github.io/trueup](https://vismek-solutions.github.io/trueup/), and cover the parts this page only mentions.

- [Getting started](https://vismek-solutions.github.io/trueup/start/getting-started/), the same ten minutes in more detail
- [Zones](https://vismek-solutions.github.io/trueup/concepts/zones/), the one idea everything else is built on
- [Boundaries](https://vismek-solutions.github.io/trueup/concepts/boundaries/), including why barrels defeat other tools
- [Reading a report](https://vismek-solutions.github.io/trueup/start/reports/), and the quieter output modes
- [Everything it checks](https://vismek-solutions.github.io/trueup/checks/), claim by claim
- [What a feature promises](https://vismek-solutions.github.io/trueup/checks/intents/), and which promises have a passing test
- [The write time guard](https://vismek-solutions.github.io/trueup/agents/guard/), in full
- [Starting on code you already have](https://vismek-solutions.github.io/trueup/agents/baseline/)
- [Keeping the linter you already have](https://vismek-solutions.github.io/trueup/integrations/linters/)
- [Monorepos](https://vismek-solutions.github.io/trueup/concepts/monorepos/), where each package keeps its own rules
- [Configuration](https://vismek-solutions.github.io/trueup/reference/config/), every key and every command

## How this is tested

The suite is checked with [Stryker](https://stryker-mutator.io), which changes one thing in the source at a time and runs the tests again. A test that executes a branch without asserting anything about it lets the change through, so it counts as a gap here rather than as coverage.

That is the same failure this tool exists to catch between files, turned back on the tests themselves.

[The full reports](https://vismek-solutions.github.io/trueup/reference/testing/) are published with the guides. They show every change that was tried, and the ones no test noticed.

## Cost

A full check on a 900-file monorepo takes about a tenth of a second. The guard takes about the same, including the time to start the process.

## Working on trueup itself

```
packages/trueup    the checker, the CLI, and the write-time guard
packages/intents   the intents command and its Vitest reporter
apps/docs          the documentation site
trueup.config.ts   what this repo asserts about itself
```

trueup checks its own shape, so the first thing to run on a clone is the tool:

```sh
pnpm install
pnpm run check
```

The guides are readable from the repo the same way they are from the package:

```sh
pnpm run docs
pnpm run docs concepts/zones
```
