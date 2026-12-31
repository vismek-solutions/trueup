---
title: Getting started
description: Install trueup, write down the shape of your project in one file, and run it.
---

This takes about ten minutes on an ordinary project. You need Node 24 or newer.

Would you rather see a finished setup first? Copy the [config demo](https://github.com/vismek-solutions/trueup/tree/main/examples/config), a small shop with a rulebook you can break.

Install it as a development dependency:

```sh
npm install --save-dev @vismek-solutions/trueup
```

Then let it write a first draft of your rules for you:

```sh
npx trueup init
```

```
wrote trueup.config.ts

zones     spec · api · domain · app
runners   biomeRunner · eslintRunner, over test · src only

next      add `boundaries` to say which zones may reach which
          turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean
          run `trueup` to see what it finds
```

[A zone](/concepts/zones/) is a name you give to a group of files. The draft takes them from your folders: one for each top level source folder, one for your tests, and a catch all for whatever is left. In a workspace, every package gets [a rulebook of its own](/concepts/monorepos/#starting-from-the-workspace).

The runners are the linters it found in your package.json. [Their findings](/integrations/linters/) come back in the same report.

The [boundaries](/concepts/boundaries/) are missing from the draft, because no folder layout can say which way your dependencies should run. That part is yours to write.

The rest of this page uses another project, a small shop without a linter. Its boundaries are already written:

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

If you prefer plain data to code, write the same settings as [a trueup.yaml](/reference/config/#the-config-as-yaml) instead.

Then run it.

```sh
npx trueup
```

```
coverage  9 files · 6 edges · 6 symbol · 0 namespace · 0 external · 0 builtin · 0 unresolved
zones     spec 1 · components 2 · hooks 1 · api 1 · domain 1 · app 1 · server 1 · 1 unclassified

the-analysis-reached-files                  ok
every-import-resolves                       ok
every-imported-name-is-exported             ok
every-imported-name-is-unambiguous          ok
every-file-belongs-to-a-zone                1 error
    scripts/seed.ts  matches no zone
    ────────
    A file matches no zone, so no boundary or seam rule applies to it.

    Do this:
    - Move it under an existing zone.
    - Or declare a zone that covers it.
    - Or leave its folder out with `ignoreDirectories`, when the folder is not part of this project.
      The key replaces the default list, so spread `IGNORED_DIRECTORIES` into it, or list the
      default folders again in a trueup.yaml.
    - Run `trueup explain <file>` to see what a location would allow.

every-zone-has-a-file                       ok
every-zone-pattern-matches-a-file           ok
every-rule-names-a-declared-zone            ok
every-import-respects-its-zone-boundary     1 error
    src/hooks/useCart.ts:1:10  is hooks and may not reach components: CartRow from src/components/CartRow.tsx
    ────────
    Code in one zone reached a symbol declared in a zone it may not reach.

    Do this:
    - Move the code to a zone that may reach the target.
    - Or move what the caller needs to a zone the caller may reach.
    - Run `trueup explain <file>` to see what a file may reach.

    Not the fix: widening the rule so the edge becomes legal.

no-zones-form-a-cycle                       ok

10 claims · 2 errors · 0 warnings
```

The first finding is a file that no zone covers, so no rule is watching it. The second is an import between two parts of the project that the boundaries keep apart. [Reading a report](/start/reports/) explains the other lines.

If your first run finds more than you can fix now, [record those problems](/agents/baseline/) and only new ones will fail. Please do not weaken a rule to get there.

## Reading that config

**The zones** say this project has seven kinds of file, and their names are yours to invent. Start with one zone for each top level folder inside your source directory, plus one for tests. Then merge any two zones you would never write a rule between.

**[Their order matters](/concepts/zones/).** A file belongs to the first zone that matches it. The test zone stands first, so a test inside the components folder counts as a test. The app zone covers the whole source directory, so it stands after the zones for single folders in it.

**The boundaries** say which zones a zone may reach. Here the api may reach no other zone. A zone with no rule of its own is unrestricted, so you can add rules one zone at a time.

Ask about any file, and you see its zone and what it may reach:

```sh
npx trueup explain src/components/CartRow.tsx
```

```
<answer>
<paths>
* src/components/CartRow.tsx
</paths>
<zone>components</zone>
<may-reach>
* components
* hooks
* api
</may-reach>
</answer>
```

### If you use path aliases or import stylesheets

Both work with no setting. An import with a prefix from your tsconfig.json is followed to its file. A stylesheet, an image or a data file counts as something outside your code, and is reported only when the file does not exist.

An import that fails to resolve is usually a typo or a package that is not installed. If your build tool makes up the name, [declare it](/concepts/boundaries/#imports-your-build-tool-supplies).

## Running it in CI

```json
{ "scripts": { "lint:arch": "trueup" } }
```

Run that script as a step in your pipeline. It fails whenever there is something to fix, and the [exit codes](/start/reports/#exit-codes) tell you why.

## What to do next

- [Blocking a bad edit](/agents/guard/), if an agent writes code in this repository. It is the only part that stops a violation instead of reporting it.
- [What it checks](/checks/), to see what else you can turn on.
- [Your existing linter](/integrations/linters/), so that one command and one exit code cover everything.
