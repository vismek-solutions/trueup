# Contributing to trueup

Bug reports, fixes and clearer guides are welcome, from people and from the agents that work for them. This page takes you from a fresh clone to a pull request that can be merged.

## Before you write code

- **You found a bug.** [Open an issue](https://github.com/vismek-solutions/trueup/issues) with a small rulebook, the files that show the problem, and the output you got. Please rebuild the case with made up names, so that no private code ends up in public. If you already have the fix, send the pull request directly.
- **You found a way around the guard, or another security problem.** Please [report it privately](https://github.com/vismek-solutions/trueup/security/advisories/new) and not in an issue, so that it can be fixed before everybody reads about it.
- **You want a new check, setting or command.** Open an issue first and describe what went wrong in your project without it. A check that is wrong now and then gets switched off, so it helps to talk about the odd cases before you build it.
- **A guide confused you.** Tell us where you stopped reading. That is a bug too.

## Set up

You need git, [pnpm](https://pnpm.io/installation) and Node 24 or newer. Fork the repository, then clone your fork:

```sh
git clone https://github.com/your-name/trueup.git
cd trueup
pnpm install
```

These three commands have to pass before a change is done, so run them once now:

```sh
pnpm run check
pnpm test
pnpm typecheck
```

The first one runs trueup and the linters on this repository. On your machine it also lets the linters repair what they can, so a file may change while it runs.

There is nothing to build while you work, because the command runs from the source. To try your change on a project that uses trueup, call it from the folder of that project:

```sh
node ../trueup/packages/trueup/bin/trueup.js
```

## Find your way around

| folder | what it holds |
|---|---|
| `packages/trueup` | the checker, the command line and the guard |
| `packages/intents` | the intents command and its Vitest reporter |
| `packages/schema` | the formats of `trueup.yaml` and of an intent file, with the code that reads them |
| `apps/docs` | the guides, which are published as a site and ship with the package |
| `examples` | three demo projects that install trueup from npm, apart from our workspace |
| `.intents` | what trueup promises about itself |

The rulebook at the root and the one in each package say which code may use which. Before you add a file, ask what it may reach from there:

```sh
node ./packages/trueup/bin/trueup.js explain packages/trueup/src/cli/new-file.ts
```

## What belongs to a change

- **A test that fails without it.** Add to an existing test file where one fits.
- **The guide page that describes it.** The table in [CLAUDE.md](CLAUDE.md) says which page goes with which change. That file is written for agents, and it holds for people as well.
- **A line in the changelog.** It goes under Unreleased in `packages/trueup/CHANGELOG.md` and says what is different for the user. A change to tests or to the build needs none.

Copy example output in a guide from a real run. Output written from memory has been wrong every time.

### When a check fails

The report says what to do about each finding. For more, ask for the guide behind the claim:

```sh
pnpm run docs no-declaration-is-written-twice
```

Please fix the code and leave the rule as it is. Widening a rulebook or adding to `trueup.baseline.json` makes the check pass and hides the problem. If a rule looks wrong to you, leave it failing and say so in the pull request.

## When you touch a promise

The files in `.intents` say in plain sentences what trueup must do. The tests that prove a sentence carry its name in their title:

```ts
it("[unread-rulebook/agent-told] tells the agent the reason before the edit, whichever tool makes it", async () => {
```

You can change how such a test works, as long as it still asks for the same thing. When your change needs a different sentence, edit the sentence and explain why in the pull request. The check called promises then turns red, and a maintainer decides. [The guide on changed promises](https://vismek-solutions.github.io/trueup/checks/promise-changes/) explains the rest.

## If an agent does the work

- **Run `pnpm install` first.** The hooks in `.claude/settings.json` start trueup from its source, and they fail until its dependencies are there.
- **Claude Code needs no setup after that.** It reads CLAUDE.md, gets the structure at the start of a session, and has each edit checked by the guard.
- **Any other agent has to be told.** Ask it to read CLAUDE.md and this page before it starts, and to run the three commands before it stops.
- **Read the change yourself before you send it.** You are the one who answers questions about it.

## Open the pull request

Say what a user notices, and what happened before. Two checks have to pass:

- **check** runs the three commands from above and compares the promises with the tests. Then it builds the packages and the guides, and a broken link in a guide fails it.
- **promises** compares the files in `.intents` with those on the main branch.

A maintainer has to start the checks on your first pull request, so do not worry when nothing happens at once.

Whether your tests would notice a mistake is measured at night on the main branch, and no pull request waits for it. You can ask for your own lines, which takes some minutes:

```sh
pnpm run mutate:changed packages/trueup
```

It prints each small mistake that made no test fail. Some of them change nothing a test could see, so the list does not have to be empty.

Maintainers make the releases. trueup is published under the [Apache License 2.0](LICENSE), and what you send in is published under the same license.
