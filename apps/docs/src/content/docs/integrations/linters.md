---
title: Keeping the linter you already have
description: trueup hands the ordinary checks to the tools you already run, and reports their findings beside its own.
claims:
  - every-delegated-tool-ran#silence-is-not-the-same-as-nothing-found
---

Yes, you can keep it. Nothing here replaces eslint, biome or oxlint.

The rules on this site cover what a linter has no way to say, such as which parts of your project may reach which. Everything else is handed to the tool you already have. Its findings come back in the same report, and go in the same [baseline](/agents/baseline/).

The setting that hands a job to another tool is called a runner. You add one to your trueup.yaml:

```yaml
runners:
  - use: eslint
```

The others are biome, oxlint and fallow. Add only the ones your project already installs.

In a [trueup.config.ts](/reference/config/#the-config-as-typescript), a runner is a function that you call. They are named eslintRunner, biomeRunner, oxlintRunner and fallowRunner, and they take the same options.

[trueup init](/start/getting-started/) adds the ones it finds in your package.json. It also points eslint, biome and oxlint at the directories your [zones](/concepts/zones/) cover. Do the same if you write the config by hand, because a linter pointed at the whole project reads generated files too. The option is called patterns for eslint, and paths for biome and oxlint.

These three run the copy in node_modules/.bin under the project root and never download one. If yours is somewhere else, name it with the command option.

### In a YAML config

In a [trueup.yaml](/reference/config/#the-config-as-yaml), write the name of the tool under `use`. The options on this page stand beside it:

```yaml
runners:
  - use: biome
    paths: [src]
    write: true
  - use: fallow
    severity: warning
```

With the write option, biome [repairs what it can](#letting-a-linter-fix-what-it-can).

An entry under paths or patterns may not start with a hyphen, because a linter reads that as an option, so write `./-old` for a folder called `-old`.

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

Each tool keeps its own severities. A rule you set to warn stays a warning here.

### Handing the rest to fallow

fallow is a codebase analyzer. Through its runner you get dead code, dependency and catalog hygiene, cycles, routing and client/server checks, and anything your own rule packs emit.

The runner leaves out fallow's own boundary rules, because trueup has its own. It does not ask for health, security and feature flags either, so [run fallow yourself](/integrations/fallow/#what-only-fallow-does) for those.

Two things may surprise you on the first run.

**A rulebook in TypeScript comes back as unused.** fallow finds dead files by walking out from your project's entry points, and nothing tells it that your rulebook is one. Name it as a support entry in fallow's own config:

```json
{ "supportEntry": ["trueup.config.ts"] }
```

A trueup.yaml is no code, so fallow does not report it. If it names [rule files of your own](/checks/custom-rules/#rules-in-a-yaml-config), list those files there instead.

Use supportEntry rather than entry. Under entry, fallow counts the rulebook as production code, and reports trueup in your devDependencies as a dev dependency used in production.

**The run fails if you switched a rule off in fallow.** An empty category prints the same way whether the code is clean or the rule is off, so the runner refuses to guess. Turn the rule on in fallow, or give the runner a categories list that leaves it out.

Leaked private types are the one category you have to ask for, because fallow ships that rule switched off. It is worth turning on. Do it in fallow's own config:

```json
{ "rules": { "private-type-leaks": "error", "require-suppression-reason": "error" } }
```

Then ask for the whole set. A list you write replaces the default one, so in YAML it holds every name:

```yaml
runners:
  - use: fallow
    categories:
      - unused_files
      - unused_exports
      - unused_types
      - unused_enum_members
      - unused_class_members
      - unused_dependencies
      - unused_dev_dependencies
      - unused_optional_dependencies
      - unlisted_dependencies
      - type_only_dependencies
      - test_only_dependencies
      - dev_dependencies_in_production
      - unused_dependency_overrides
      - misconfigured_dependency_overrides
      - unused_catalog_entries
      - empty_catalog_groups
      - unresolved_catalog_references
      - private_type_leaks
      - duplicate_exports
      - circular_dependencies
      - re_export_cycles
      - route_collisions
      - dynamic_segment_name_conflicts
      - invalid_client_exports
      - misplaced_directives
      - mixed_client_server_barrels
      - policy_violations
      - stale_suppressions
```

In TypeScript, the package exports the same list as FALLOW_CATEGORIES.

With no command given, the runner fetches fallow 3.57.0 through npx, the version it was checked against. A project that installs fallow itself points the runner at its own copy:

```yaml
runners:
  - use: fallow
    command: [node_modules/.bin/fallow]
```

To see everything fallow finds as warnings only, so that none of it fails the run, give the runner a severity:

```yaml
runners:
  - use: fallow
    severity: warning
```

### Copy-paste, from fallow

fallow also has a clone detector. It finds a block of code that stands in two places, also when the block is only a part of a function. [The duplication check](/checks/duplication/) compares whole declarations, so it cannot see that. The detector is off unless you ask for it:

```yaml
runners:
  - use: fallow
    duplication:
      mode: weak
      minLines: 5
      minTokens: 30
```

The mode says how far two copies may differ:

- **weak** ignores what stands inside a string. The names of variables and the numbers have to be the same.
- **semantic** ignores those as well, so it also finds a copy that was renamed. It reports far more: on trueup's own repository, about 25 times as many copies as weak mode with the numbers above.

Please do not lower these numbers until the detector finds what the duplication check finds. That [buries you in noise](/checks/duplication/#this-is-not-a-copy-paste-detector).

In semantic mode, expect one kind of false positive: two functions with the same shape and different meanings. Other names do not close such a finding, so put it in the baseline.

### oxlint, if you are on TypeScript 7

The typescript-eslint parser refuses to load against TypeScript 7, which takes eslint out of play for TypeScript there. The oxlint binary carries its own parser and implements most of the eslint rules.

Some of those rules are off until you turn them on in oxlint's own config. The runner needs nothing more. To hear about certain rules only, name them as categories:

```yaml
runners:
  - use: oxlint
    paths: [src]
    categories: [eslint/max-params]
```

A category whose rule is off fails the run, because it could never report anything. This one is off by default, so turn it on in oxlint's config first.

### Letting a linter fix what it can

```yaml
runners:
  - use: biome
    write: true
```

Biome applies its safe fixes, and the report keeps only what it could not fix. The oxlint and eslint runners take the same option. It is off by default.

This entry repairs files everywhere except where the variable `CI` is set, and most build servers set it. In TypeScript, a plain true repairs in CI too, so set it there only while `process.env.CI` is undefined.

Biome's unsafe fixes can change what your code does, so this option does not apply them.

Please keep a flag that starts the repair, such as `--fix` for eslint, out of the command option. The tool would then write while the others are still reading, and the next check could give a different answer.

### Catching a rule the agent silenced

```yaml
runners:
  - use: eslint
    reportSuppressed: true
```

Every eslint-disable comment that hides a finding now becomes a finding itself, with the reason if one was written. Record the ones you already have in the baseline. A new one then counts like any finding of that rule, so it fails the run when the rule is set to error.
