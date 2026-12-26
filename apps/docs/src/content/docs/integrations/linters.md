---
title: Keeping the linter you already have
description: trueup hands the ordinary checks to the tools you already run, and reports their findings beside its own.
claims:
  - every-delegated-tool-ran#silence-is-not-the-same-as-nothing-found
---

Yes, you can keep it. Nothing here replaces eslint, biome or oxlint.

The rules on this site cover what a linter has no way to say, such as which parts of your project may reach which. Everything else is handed to the tool you already have. Its findings come back in the same report, and go in the same [baseline](/agents/baseline/).

The setting that hands a job to another tool is called a runner. You add one to your config:

```ts
import { eslintRunner } from "@vismek-solutions/trueup";

runners: [eslintRunner()]
```

The others are biomeRunner, oxlintRunner and fallowRunner. Add only the ones your project already installs.

[trueup init](/start/getting-started/) adds the ones it finds in your package.json. It also points eslint, biome and oxlint at the directories your [zones](/concepts/zones/) cover. Do the same if you write the config by hand, because a linter pointed at the whole project reads generated files too. The option is called patterns for eslint, and paths for biome and oxlint.

These three run the copy in node_modules/.bin under the project root and never download one. If yours is somewhere else, name it with the command option.

## Silence is not the same as nothing found

A runner fails the check when the tool it wraps is silent, missing, misconfigured or unparseable. It also fails when the tool analysed nothing, or has switched off a rule the runner was counting on.

You see that as a finding under every-delegated-tool-ran, and it names the cause. It is never recorded in a baseline, because a tool that could not run has not found your code clean.

## What comes back

Each category of finding becomes a [claim](/start/reports/) of its own. So the borrowed findings sit in the report next to the rules from here:

```
every-import-respects-its-zone-boundary     ok
no-zones-form-a-cycle                       ok
every-delegated-tool-ran                    ok
oxlint/eslint/no-unused-vars                2 warnings
    src/api/money.ts:1:7  Variable 'CURRENCY' is declared but never used. Unused variables should start with a '_'.
    src/api/money.ts:4:9  Variable 'rate' is declared but never used. Unused variables should start with a '_'.
    ────────
    Reported by oxlint, not by these rules.

    Do this:
    - Consider removing this declaration.
    - Read about the rule at https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-unused-vars.html


12 claims · 0 errors · 2 warnings
```

The steps under a finding come from the tool that reported it. oxlint sends a hint and a page for the rule. For biome and fallow you get the command that explains the rule. eslint's report holds neither, so there the line tells you to consult eslint.

Each tool runs with your project root as its working directory, and keeps its own severities. A rule you set to warn stays a warning here.

### Handing the rest to fallow

fallow is a codebase analyzer. Through its runner you get dead code, dependency and catalog hygiene, cycles, routing and client/server checks, and anything your own rule packs emit.

Two things may surprise you on the first run.

**Your rulebook comes back as unused.** fallow finds dead files by walking out from your project's entry points, and nothing tells it that your rulebook is one. The same goes for any rule file it imports:

```
fallow/unused_files                         2 errors
    rules/no-console.ts  unused files
    trueup.config.ts  unused files
```

Name the rulebook as a support entry in fallow's own config, the place for tooling files that never run in production:

```json
{ "supportEntry": ["trueup.config.ts"] }
```

The list adds to the entry points fallow finds by itself. Use supportEntry rather than entry. Under entry, fallow counts the rulebook as production code, and reports trueup in your devDependencies as a dev dependency used in production.

**The run fails if you switched a rule off in fallow.** An empty category prints the same way whether the code is clean or the rule is off, so the runner refuses to guess:

```
every-delegated-tool-ran                    1 error
    fallow did not run: these rules are off in fallow's own config, so the categories relying on
    them can never report: private-type-leaks. Turn them on in fallow, or drop the category from
    the runner.
```

Turn the rule on in fallow, or give the runner a categories list that leaves it out.

Leaked private types are the one category you have to ask for, because fallow ships that rule switched off. It is worth turning on. Do it in fallow's own config:

```json
{ "rules": { "private-type-leaks": "error", "require-suppression-reason": "error" } }
```

Then ask for the whole set:

```ts
import { FALLOW_CATEGORIES, fallowRunner } from "@vismek-solutions/trueup";

fallowRunner({ categories: [...FALLOW_CATEGORIES] })
```

What the runner leaves out:

- **What trueup answers itself.** These are unresolved imports and the three boundary categories.
- **Separate fallow commands.** Health, security, feature flags and semantic similarity are not called.

With no command given, the runner fetches fallow 3.57.0 through npx, the version it was checked against. A project that installs fallow itself points the runner at its own copy:

```ts
fallowRunner({ command: ["node_modules/.bin/fallow"] })
```

**To get warnings only.** A rule set to warn in fallow's own config comes back as a warning. The runner can say so for everything fallow finds, and then none of it fails the run:

```ts
fallowRunner({ severity: "warning" })
```

### Copy-paste, from fallow

fallow also has a clone detector. It finds near-miss copies, the same shape written out again in different words, which [the duplication check](/checks/duplication/) cannot see. It is off unless you ask for it:

```ts
fallowRunner({ duplication: { mode: "weak", minLines: 5, minTokens: 30 } })
```

Please do not lower these numbers until the detector finds what the duplication check finds. [The measurements](/checks/duplication/#this-is-not-a-copy-paste-detector) show how much noise that brings. Run both, each at its own threshold.

Each clone group arrives as one finding per instance, and the findings share a group. The run that shows you one problem at a time shows the whole group as that one problem:

```sh
npx trueup --next
```

Expect one kind of false positive: two functions with the same shape and different meanings. Weak mode ignores the names, so it cannot tell them apart. Rename them so the next reader can, then put the finding in the baseline.

### oxlint, if you are on TypeScript 7

The typescript-eslint parser refuses to load against TypeScript 7, which takes eslint out of play for TypeScript there. The oxlint binary carries its own parser, needs no TypeScript API, and implements most of the eslint rules.

Some of those rules are switched off until you ask for them, such as the cap on how many parameters a function takes. Turn it on in oxlint's own config first:

```json
{ "rules": { "eslint/max-params": ["error", { "max": 3 }] } }
```

The runner needs nothing more. To hear about certain rules only, name them as categories:

```ts
oxlintRunner({ paths: ["src"], categories: ["eslint/max-params"] })
```

A category whose rule is off in oxlint's config fails the run, because it could never report anything.

### Letting biome fix what it can

```ts
biomeRunner({ write: process.env.CI === undefined })
```

Biome applies its safe fixes, and the report keeps only what it could not fix. The oxlint and eslint runners take the same option. It is off by default, and should stay off in CI, as it does here.

A tool repairs only when it has reported something, and two tools never repair at the same time. If a repair changes a file, every tool and every rule reads the project again. The report then describes your files as they are after the repair.

Biome's unsafe fixes can change what your code does, so this option does not apply them. Leave it that way where an agent works, because it will not notice that the meaning changed. If you want them anyway, add biome's own flag to its command:

```ts
biomeRunner({
  command: ["node_modules/.bin/biome", "lint", "--unsafe"],
  write: process.env.CI === undefined,
})
```

Please keep a flag that starts the repair, such as `--fix` for eslint, out of the command option. The tool would then write while the others are still reading, and the next check could give a different answer.

### Catching a rule the agent silenced

```ts
eslintRunner({ reportSuppressed: true })
```

Every eslint-disable comment that hides a finding now becomes a finding itself. It is filed under eslint/suppressed followed by the name of the rule, and carries the reason if one was written.

Record the ones you already have in the baseline. A new one then counts like any finding of that rule, so it fails the run when the rule is set to error.
