---
title: Configuration
description: Every key the config file accepts, and what each one does.
---

The config is one file, and the folder that holds it is the project root. Write it in one of two forms:

- **[trueup.yaml](#the-config-as-yaml)** holds your settings as plain data. No code runs in it. This is the file that [trueup init](/start/getting-started/) writes.
- **[trueup.config.ts](#the-config-as-typescript)** holds the same settings in TypeScript, so your editor completes the keys, and the file can read the environment. That is useful for anything that should behave differently in CI. The same name ending in .js or .mjs works too.

trueup looks for the config in the folder you start it in, then in each parent folder. In [a workspace](/concepts/monorepos/), the config that lists the packages is the root, also when you start inside one of them.

Only the zones are required. A config with zones alone already runs [the checks that need no key of their own](/checks/).

## The config as YAML

```yaml
# trueup.yaml
format: 1
zones:
  - name: spec
    patterns: ["**/*.test.ts"]
    role: tests
  - name: components
    patterns: [src/components/**]
  - name: hooks
    patterns: [src/hooks/**]
  - name: api
    patterns: [src/api/**]
  - name: domain
    patterns: [src/domain/**]
  - name: app
    patterns: [src/**]
    role: wiring
boundaries:
  - from: components
    allow: [hooks, api]
  - from: hooks
    allow: [api]
  - from: api
    allow: []
seams:
  - generic: components
    domain: [domain]
colocation: true
maxFilesPerDirectory: 12
runners:
  - use: oxlint
    paths: [src]
```

Further down, this page gives the shape of each setting in the notation of TypeScript. In YAML, each has the same keys, with these differences:

- **Some values need quotes.** A value that starts with a sign such as `*`, `@` or `!` means something else in YAML.
- **A linter is an entry with its name under use.** Its options stand beside the name. See [adding one in YAML](/integrations/linters/#in-a-yaml-config).
- **A rule of your own is a path.** The code stands in [a file of its own](/checks/custom-rules/#rules-in-a-yaml-config).

The file has to be called trueup.yaml. When it is named trueup.yml, the run stops and tells you the right name.

### Getting help from your editor

An editor can suggest the keys, explain each one and mark a mistake while you type. It needs a schema, which is a file that describes the format. In VS Code, install the [YAML extension by Red Hat](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) and put this comment on the first line of the trueup.yaml in the main folder:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/vismek-solutions/trueup/main/packages/schema/schemas/config.schema.json
```

The trueup.yaml of a package takes other keys, so it has a schema of its own:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/vismek-solutions/trueup/main/packages/schema/schemas/member.schema.json
```

A run checks a little more than the editor can. Only the run notices, for example, that two zones have the same name.

### The number of the format

The first line of the example says which format the file is written in. A file without it is read as format 1.

- **A newer trueup reads every older format.** It never changes the file by itself.
- **An older trueup stops at a higher number.** It asks you to update trueup.

### Moving from TypeScript

When both files are in one folder, trueup.config.ts counts, and every run says so. One command writes the YAML from the config you have. [Move to trueup.yaml](/reference/move-to-yaml/) goes through it step by step.

## The config as TypeScript

This trueup.config.ts says the same as [the trueup.yaml above](#the-config-as-yaml):

```ts
// trueup.config.ts
import { defineConfig, oxlintRunner } from "@vismek-solutions/trueup";

export default defineConfig({
  zones: [
    { name: "spec", patterns: ["**/*.test.ts"], role: "tests" },
    { name: "components", patterns: ["src/components/**"] },
    { name: "hooks", patterns: ["src/hooks/**"] },
    { name: "api", patterns: ["src/api/**"] },
    { name: "domain", patterns: ["src/domain/**"] },
    { name: "app", patterns: ["src/**"], role: "wiring" },
  ],
  boundaries: [
    { from: "components", allow: ["hooks", "api"] },
    { from: "hooks", allow: ["api"] },
    { from: "api", allow: [] },
  ],
  seams: [{ generic: "components", domain: ["domain"] }],
  colocation: true,
  maxFilesPerDirectory: 12,
  runners: [oxlintRunner({ paths: ["src"] })],
});
```

## Root config

Settings with several options, such as zones and text, have a section of their own after the table.

| key | type | default | effect |
|---|---|---|---|
| `zones` | `ZoneDefinition[]` | required unless `members` is used | The names every other rule is written in. |
| `boundaries` | `BoundaryRule[]` | none | Which zones each zone may reach. |
| `seams` | `SeamRule[]` | none | [Domain leaks with no import](/checks/seams/). |
| `isolate` | `IsolationRule[]` | none | [Sibling directories](/checks/isolation/) kept apart. |
| `rules` | `Rule[]` | none | [Rules you write yourself](/checks/custom-rules/). |
| `rulePackages` | `Record<string, string>` | none | Only in trueup.yaml. [The version each package of rules must have](/checks/custom-rules/#one-version-of-a-rule-package-for-everybody). |
| `runners` | `Runner[]` | none | [Delegated tools](/integrations/linters/). |
| `members` | `string[]` | none | Globs naming [monorepo members](/concepts/monorepos/). Each reaches [as many folders down as it has parts](/concepts/monorepos/#packages-at-any-depth). An exclamation mark in front [leaves a package out](/concepts/monorepos/#leaving-a-package-out). |
| `memberNames` | `Record<string, string>` | the name of each member's folder | Another name for a member, keyed by its folder as written from the root down. Needed when [two packages have one folder name](/concepts/monorepos/#two-packages-with-one-folder-name). |
| `include` | `string[]` | the whole project | Directories to scan, written from the root down and without a pattern. An entry that is no directory stops the check. Narrowing this removes files from every check. |
| `extensions` | `string[]` | `.ts .tsx .mts .cts .js .jsx .mjs .cjs` | Replaces that list rather than adding to it. |
| `assets` | `string[]` | none | Globs naming [files a rule may read but nothing parses](/checks/custom-rules/#files-that-are-read-but-never-parsed), such as stylesheets. An exclamation mark in front of a pattern is refused beside other patterns. |
| `externals` | `string[]` | none | [Specifiers your build tool supplies](/concepts/boundaries/#imports-your-build-tool-supplies). |
| `ignoreDirectories` | `string[]` | `.git node_modules dist build out coverage .next .turbo .trueup-cache` | Directory basenames never walked into. Replaces the list, so [name the defaults again beside your own](/concepts/zones/#folders-that-are-not-part-of-your-project). A trueup.config.ts can spread `IGNORED_DIRECTORIES` from the package instead. A git worktree inside the project is passed over whatever its name, and a submodule is read. |
| `protect` | `string[]` or `{ paths?, except?, decision? }` | every rulebook, your rule files with what they import, the baseline and the hook settings | [Extra paths an agent may not edit](/agents/protection/#the-rulebook-goes-through-you), and [the files opened to it](/agents/protection/#opening-single-files). |
| `deferAtWrite` | `string[]` | none | [Claims the guard lets through at write time](/agents/guard/#claims-that-can-wait-for-the-full-check). The full check still reports them. |
| `maxFilesPerDirectory` | `number` | off | [Directory size limit](/checks/placement/#directory-size). |
| `duplication` | `number` | off | [Shortest declaration worth reporting](/checks/duplication/), in characters. |
| `colocation` | `boolean` | `false` | Turns on [the placement claims](/checks/placement/). |
| `readerships` | `boolean` | `false` | Turns on [the check for a file serving two audiences](/checks/placement/#one-file-answering-to-two-audiences). |
| `testInternals` | `boolean` | `false` | Turns on [the check for a test reaching an internal](/checks/placement/#tests-that-reach-an-internal). |
| `text` | `TextSettings` | off | [Claims over the markdown in your project](/checks/prose/). Its `files` key also joins that markdown to `assets`. |
| `reviewable` | `ReviewBudget` | off | [How large a change may grow](/checks/#how-big-a-change-can-be-reviewed) before nobody can review it. |
| `command` | `string` | `trueup` | The command named in printed guidance. Set it to `pnpm lint:arch` and every message says that. |

### Zones

```ts
{ name: string, patterns: string[], description?: string, role?: "wiring" | "tests" | "api", shared?: boolean }
```

A file belongs to the first [zone](/concepts/zones/) whose patterns match it, in the order you declared them.

- **description** tells people and agents what belongs in the zone. See [where it is shown](/concepts/zones/#saying-what-a-zone-is-for).
- **role** changes what a rule expects of the zone. See [what each role changes](/concepts/zones/#roles).
- **shared** marks a zone written to serve the layer that uses it. It changes what counts as a second customer in [the colocation check](/checks/placement/#a-layer-that-serves-one-layer).

A pattern cannot subtract. See [how to leave files out](/concepts/zones/#leaving-files-out-of-a-zone).

### Boundaries

```ts
{ from: string, allow: string[], anchor?: "declaring-file" | "imported-module", ignoreTypeOnly?: boolean }
```

A zone with no [boundary](/concepts/boundaries/) is unrestricted, and every zone reaches itself.

- **allow** names each zone this one may reach, and anything you leave off is refused. When several rules name one zone, a reach has to satisfy all of them.
- **anchor** is the file the rule judges. It defaults to the declaring file, where the thing is actually written.
- **ignoreTypeOnly** excuses imports marked with the word type.

See [when to use the last two](/concepts/boundaries/#two-options-on-a-boundary).

### Seams

```ts
{ generic: string, domain: string[], allow?: string[], minLiteralLength?: number }
```

[A seam](/checks/seams/) keeps the words your business owns out of reusable code.

- **generic** is the zone that stays clear of them, and **domain** names the zones that own them.
- **allow** lists words the two sides genuinely share.
- **minLiteralLength** is the length from which a string in the code counts. It defaults to four.

### Isolation

```ts
{ siblings: string, except?: (string | { shared: string, allow: string[] })[], wiring?: string[] }
```

[Isolation](/checks/isolation/) keeps a group of sibling directories from reaching into each other, without you naming any of them.

- **siblings** is a glob, and each star in it names a group of directories to keep apart.
- **except** lists the directories the group shares, by name rather than by path. An entry written as an object also says [which other shared directories it may reach](/checks/isolation/#an-order-among-the-shared-directories).
- **wiring** lists the files that may sit [beside the group](/checks/isolation/#files-that-sit-beside-the-group). Leave it out and that question is never asked.

Each exception is a glob matched against those names, so this one exempts every directory whose name starts with an underscore:

```yaml
isolate:
  - siblings: src/routes/*
    except: [_*]
```

See also [how to leave one name out](/checks/isolation/#leaving-one-name-out-of-a-list).

### Text

```ts
{ files: string[], comments?, strings?, marks?, words?, maxSentenceWords?, maxParagraphSentences?, maxInlineCodeWords?, links?, maxSectionWordsWithoutExample? }
```

Only files is required, and on its own it holds your writing to nothing. [The prose checks](/checks/prose/) lists the claim behind each of the other keys.

- **files** names the markdown to read. A pattern that matches no file [is an error](/checks/prose/#a-pattern-that-matches-nothing), here and under strings.
- **comments** set to true also reads [the comments in your code](/checks/prose/#the-comments-in-your-code).
- **strings** names modules whose text a person reads, so [the prose inside your code](/checks/prose/#the-prose-inside-your-code) is held to the same rules.
- **words** pairs each word you ban with the one to use instead.

See also [how to leave a folder out](/checks/prose/#leaving-a-folder-out).

### Review budget

```ts
{ additions: number, deletions: number, severity?, nearing?, base?, except? }
```

The two required numbers are the most added lines and the most removed lines a single change may carry. Going over prints a warning unless severity is set to error. [The review budget](/checks/#how-big-a-change-can-be-reviewed) explains the other options.

### Protection

```yaml
protect:
  paths: [CLAUDE.md, docs/**]
  except: [docs/drafts/**]
  decision: deny
```

Every rulebook, your rule files with what they import, the baseline and the hook settings are [covered with no configuration at all](/agents/protection/#the-rulebook-goes-through-you).

- **paths** adds files of your own. A plain list right under `protect` is the short form of it.
- **except** opens a file to agents in every mode, also one of those that need no configuration. Every run names the files you opened. See [when to make an exception](/agents/protection/#opening-single-files).
- **decision** is ask, deny or allow, and it defaults to ask. In a permission mode that asks you nothing, [ask becomes a refusal](/agents/protection/#when-nobody-is-there-to-answer). Allow [hands the rulebook to the agent](/agents/protection/#handing-the-rulebook-over).

## Members

A member is one package inside [a workspace](/concepts/monorepos/) that keeps its own rules.

```ts
{ zones: ZoneDefinition[], allow?: (string | { package: string, for: string[] })[], boundaries?, seams?, isolate?, rules?, maxFilesPerDirectory?, doorsFromExports?: boolean }
```

These are all the keys a member takes. Every other key stays in the root config, and the run refuses a member that sets one. They stand in [the trueup.yaml of the package](/concepts/monorepos/#what-init-writes-for-each-package). A trueup.config.ts there passes them to defineMember, as the root passes its own to defineConfig.

- **zones** is required, and its patterns count from the package's own folder. So do the ones under isolate.
- **allow** names the other packages this one may reach. See [what a member may reach](/concepts/monorepos/#what-a-member-may-reach). An entry with package and for opens one [to some zones only](/concepts/monorepos/#opening-a-package-to-some-zones-only).
- **doorsFromExports** builds the api zone from the exports field of package.json. See [when that works](/concepts/monorepos/#the-door-is-written-down-twice).
- **rules** see only this package. See [rules that belong to one package](/concepts/monorepos/#rules-that-belong-to-one-package).

## Command line

| | |
|---|---|
| `npx trueup init` | write a starting trueup.yaml, and one per workspace package |
| `npx trueup migrate` | [write a trueup.yaml](/reference/move-to-yaml/) beside each config in TypeScript or JavaScript, with the same rules |
| `npx trueup` | the full report |
| `npx trueup --dots` | one character per claim |
| `npx trueup --next` | one problem, then stop |
| `npx trueup --next=<claim>` | one problem, from a claim that text names, or that a config key of that name turns on |
| `npx trueup --json` | machine-readable |
| `npx trueup --gitlab` | [GitLab Code Quality](/start/reports/#on-a-gitlab-merge-request) |
| `npx trueup --github` | [SARIF for GitHub code scanning](/start/reports/#on-a-github-pull-request) |
| `npx trueup --update-baseline` | record current violations |
| `npx trueup --prune-baseline` | [remove the recorded violations that are fixed](/agents/baseline/#when-you-fix-one), and accept nothing |
| `npx trueup --config=<path>` | use a specific config; every command that reads one takes it, the guard included |
| `npx trueup --help` | this list, printed by the tool itself |
| `npx trueup explain <path>...` | what each file may reach, once for files that share an answer |
| `npx trueup explain <path>#<name>` | who reads one name, and what moving it would cost |
| `npx trueup explain --needs=<paths>` | [where a new file may live](/concepts/zones/#asking-where-a-new-file-may-live) |
| `npx trueup explain --read-by=<paths>` | narrows that answer to what its readers may reach, without the places another check would refuse |
| `npx trueup explain <path>... --read-by=<paths>` | [what stands against a place you have in mind](/concepts/zones/#checking-a-place-you-have-in-mind); takes `--needs` too, or that flag alone |
| `npx trueup explain --ungoverned` | [zone pairs no boundary rule refuses](/concepts/boundaries/#traffic-no-rule-refuses) |
| `npx trueup activate` | [every zone, boundary and setting in force](/agents/instructions/#handing-an-agent-the-whole-shape) |
| `npx trueup agent-instructions` | a block to append to your agent's memory file |
| `npx trueup docs` | [every guide that ships with this version](/agents/instructions/#the-guides-travel-with-the-package) |
| `npx trueup docs <topic>...` | one of those guides for each topic, or the section that explains a claim, with the names of the parts it leaves closed |
| `npx trueup text` | the prose commands, with what each one is for |
| `npx trueup text calibrate` | [what your own prose measures](/checks/prose/#setting-a-limit-you-can-defend), so a text limit comes from it |
| `npx trueup intents show` | [what each feature promises](/checks/intents/), the status of each promise, and the words it uses |
| `npx trueup intents show <intent>` | the same for one feature |
| `npx trueup intents show --results=<path>` | takes the status of each promise from that recorded test run |
| `npx trueup intents show <intent> --results=<path> --technical` | also lists [the technical tests of the feature](/checks/intents/#marking-a-technical-test) |
| `npx trueup intents check --results=<path>` | each promise with the test behind it; fails when one of them is broken or its test did not run |
| `npx trueup intents check --results=<path> --unsorted` | also lists [the tests that name no promise and no feature](/checks/intents/#finding-what-nobody-promised) |
| `npx trueup intents check --results=<path> --fail-unsorted` | lists the same tests and [fails when there is one](/checks/intents/#requiring-a-mark-on-every-test) |
| `npx trueup intents check --results=<path> --json` | the same answer, machine-readable |
| `npx trueup intents compare --since=<commit>` | [what is different in the promises since a commit](/checks/promise-changes/); fails when one changed or lost a test |
| `npx trueup intents compare --since=<commit> --json` | the same answer, [machine-readable](/checks/promise-changes/#reading-the-comparison-from-a-script) |
| `npx trueup guard` | read a hook payload on stdin |

An argument that is not on this list is an error.
