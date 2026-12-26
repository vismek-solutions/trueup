---
title: Monorepos
description: The root config names your packages, and each package names its own zones and what it may reach.
claims:
  - every-api-zone-is-exported#the-door-is-written-down-twice
  - every-grant-has-a-dependency#a-grant-with-no-dependency
---

In a monorepo the root config only names your packages. Each package then names its own [zones](/concepts/zones/) and what it may reach, in a file beside its own code.

```ts
// trueup.config.ts
export default defineConfig({
  members: ["packages/*", "apps/*"],
});
```

A package named there is a member. The file with its rules is its rulebook, and the config at the root is a rulebook too.

## Starting from the workspace

You do not have to write those files yourself:

```sh
npx trueup init
```

It reads pnpm-workspace.yaml, or the workspaces field in package.json. Then it writes the root config and a rulebook for every package it finds. All of it is a draft, and yours to change.

```
wrote trueup.config.ts
wrote apps/web/trueup.config.ts
wrote packages/lib/trueup.config.ts
wrote packages/ui/trueup.config.ts

members   packages/* · apps/*
runners   oxlintRunner, over packages · apps only

no zone   e2e
          source no member claims; give it zones in the root config, or it fails as
          unclassified and your linters never see it
```

Act on the block headed no zone first. Init cannot know what the e2e directory is, so it writes no zone for it. Until you give it one, every file in it fails the check.

### When a package is listed as kept or as no source

A package that already has a rulebook keeps it and is listed as kept.

A package holding no code yet gets a rulebook anyway and is named under no source. Its zones match nothing, and the check reports that as an error until the package holds code.

## What init writes for each package

Each member rulebook comes out with its zones and its allow list. The patterns count from the package's own folder.

```ts
// apps/web/trueup.config.ts
import { defineMember } from "@vismek-solutions/trueup";

export default defineMember({
  allow: ["lib"],
  zones: [
    { name: "pages", patterns: ["src/pages/**"] },
    { name: "evals", patterns: ["evals/**"] },
    { name: "app", patterns: ["**"] },
  ],
});
```

The allow list starts out as the workspace dependencies the package already declares. After that it is yours to keep, and [a check](#a-grant-with-no-dependency) reports an entry that package.json no longer backs.

A package whose package.json names its [barrel](/concepts/boundaries/) in exports gets that file as an api zone. That zone is the package's door, so a grant opens it rather than the whole package.

```ts
// packages/lib/trueup.config.ts
export default defineMember({
  zones: [
    { name: "api", patterns: ["src/index.ts", "src/vet/index.ts"], role: "api" },
    { name: "domain", patterns: ["src/domain/**"] },
    { name: "vet", patterns: ["src/vet/**"] },
  ],
});
```

### The first door closes the rest

A package with no api zone has no door, so a grant opens all of it. Declaring the first one closes everything else in that package at the same moment. Any package that was reaching past the door starts failing:

```
every-import-respects-its-zone-boundary  1 error
    packages/app/src/spec.ts:1:10  is app/specs and may not reach lib/routes: home from packages/lib/src/routes/home.ts
```

The errors land in the files of the other packages, not in the rulebook you edited. The remedy printed under the finding names the door.

Init writes a door only onto a file it found in the tree. An exports entry that points at build output gives none.

## What a member may reach

Nothing, until it says so. A member reaching another member it did not name is an error.

```ts
// apps/web/trueup.config.ts
export default defineMember({
  allow: ["lib"],
  zones: [{ name: "pages", patterns: ["src/**"] }],
});
```

Naming lib there opens lib's api zones and nothing else. A package with no api zone opens entirely. So one of the two imports in this file gets past the check, and one does not.

```ts
// apps/web/src/cart.ts
import { formatMoney } from "@shop/lib";
import { isSettled } from "@shop/lib/domain/order";
```

```
every-import-respects-its-zone-boundary     1 error
    apps/web/src/cart.ts:2:10  is web/pages and may not reach lib/domain: isSettled from packages/lib/src/domain/order.ts
```

Each zone name carries its package in front, so lib/domain is the zone domain of lib. To use isSettled in web, export it from lib's door and import it from there.

### Judged on the module you imported

Between members, a reach is judged on the module you imported and not on the file that declares the name. The api zone is the contract between two packages, so what it re-exports is deliberate. Inside one package the rule still [follows the name](/concepts/boundaries/#the-rule-follows-the-name-you-import) to its declaring file.

A root rule that names a member is judged on the module as well. Asking for declaring-file anchoring on such a rule is refused, because no door could ever satisfy it.

## Adding a package later

A new package is written in this order, because the root config is the only place that says which packages exist.

1. **Name its folder under members in the root config.** A folder that one of the patterns already covers needs no change there.
2. **Write the package's own rulebook.** It comes before any other file in the new folder.
3. **Write the code.** The rules then hold from the first file on.

### When an agent adds the package

[The guard](/agents/guard/) asks you about both rulebooks. In a [mode that asks you nothing](/agents/guard/#when-nobody-is-there-to-answer) it refuses them. Write those two files yourself in that case, and leave the code to the agent.

### When a step was missed

Without the first step the root never reads the package's rulebook, so the rules in it hold nothing. The check says so:

```
every-file-belongs-to-a-zone                1 error
    apps/server/trueup.config.ts  is a rulebook that the root rulebook does not read
```

Without the second step a pattern covers a folder that has no rulebook. That stops the check for every package, not only for the new one:

```
the rulebook was found but could not be read, so nothing was checked
  apps/server matches a `members` pattern but holds no configuration file
  Until it loads, every rule it declares is off, and no run will say so.
```

## When the workspace needs more

### Packages at any depth

A workspace file may name your packages with two stars. Your package manager then looks for a package.json file at every depth:

```yaml
# pnpm-workspace.yaml
packages:
  - "packages/**"
```

Under members, a pattern reaches only as many folders down as it has parts. So init writes the packages it found there instead of the pattern:

```ts
// trueup.config.ts
export default defineConfig({
  members: ["packages/lib", "packages/web/app"],
});
```

It does the same when a pattern with one star also reaches a folder without a package.json file, because every member needs a rulebook.

A package you add later needs an entry of its own in that list. When your packages all sit side by side, shorten the list to one pattern with a single star. It covers the new ones as well.

One package may also lie inside another. Name both of them, and each file belongs to the innermost package that holds it:

```ts
// trueup.config.ts
export default defineConfig({
  members: ["packages/lib", "packages/lib/plugins/red"],
});
```

The zones and the rules of lib then leave the files of red alone, even with a pattern as wide as two stars. The maxFilesPerDirectory of lib stops there too. When red sets no number of its own, the one in the root config holds.

### Two packages with one folder name

A member is named after its own folder. So packages/admin/app and packages/web/app would both be called app, and a rule naming app could mean either one. The root config tells them apart:

```ts
// trueup.config.ts
export default defineConfig({
  members: ["packages/*/app"],
  memberNames: {
    "packages/admin/app": "admin-app",
    "packages/web/app": "web-app",
  },
});
```

From then on you write the new name wherever you would write the folder name. That means the allow list of another package, and every rule in the root config. Reports use it too.

The init command writes these names for you and says which ones it chose:

```
renamed   packages/admin/app as admin-app · packages/web/app as web-app
          each shares its folder name with another package, so `memberNames` in the
          root config tells them apart
```

When you pick a better one, change it in each allow list and each root rule that uses it.

You may also meet this when a new package takes a folder name that is already in use. The check then stops until one of the two has another name:

```
the rulebook was found but could not be read, so nothing was checked
  app is claimed more than once, by the member packages/admin/app and the member packages/web/app. Give a member another name under `memberNames` in the root configuration.
  Until it loads, every rule it declares is off, and no run will say so.
```

### Leaving a package out

An exclamation mark in front of a pattern leaves the folders it names out of the members. pnpm reads its workspace file the same way, so init copies such a line as it is:

```ts
// trueup.config.ts
export default defineConfig({
  members: ["packages/*", "!packages/old"],
});
```

The old package then needs no rulebook, and init writes none into it. Its code is still part of your project, so init lists it as code without a zone:

```
no zone   packages/old
          source no member claims; give it zones in the root config, or it fails as
          unclassified and your linters never see it
```

One zone in the root config is enough to settle that:

```ts
// trueup.config.ts
export default defineConfig({
  members: ["packages/*", "!packages/old"],
  zones: [{ name: "old", patterns: ["packages/old/**"] }],
});
```

Use the mark this way only under members. A zone reads it differently, and has [its own way to leave files out](/concepts/zones/#leaving-files-out-of-a-zone).

### Boundaries inside one package

A package can also keep its own zones apart:

```ts
// packages/lib/trueup.config.ts
export default defineMember({
  zones: [
    { name: "api", patterns: ["src/index.ts"], role: "api" },
    { name: "domain", patterns: ["src/domain/**"] },
    { name: "engine", patterns: ["src/engine/**"] },
  ],
  boundaries: [{ from: "domain", allow: [] }],
});
```

Such a boundary judges only imports that stay inside the package. The empty list says that domain reaches nothing else in lib. It says nothing about other packages, because the [allow list of the member](#what-a-member-may-reach) decides that.

Two packages may use the same zone name. The domain of lib and the domain of ui are two different zones.

### Forbidding a package something from the root

A member can grant itself anything, so a member's own word is not a rule. The root writes the prohibitions no member may lift:

```ts
boundaries: [{ from: "web", allow: [] }]
```

Now the import that web granted itself is refused as well:

```
every-import-respects-its-zone-boundary     2 errors
    apps/web/src/cart.ts:1:10  is web/pages and may not reach lib/api: formatMoney from packages/lib/src/index.ts
    apps/web/src/cart.ts:2:10  is web/pages and may not reach lib/domain: isSettled from packages/lib/src/domain/order.ts
```

- **A member's name stands for its zones.** As the from of a rule it means all of them. In an allow list it means the api zones, or every zone when the package has no api zone.
- **The rule governs only what the package reaches outside.** Its own zones stay reachable from each other, even with an empty allow list.
- **A root rule can only narrow what a member granted itself.** When several rules name one zone, a reach has to satisfy all of them.
- **The root needs no zones of its own.** Declare some only for files that sit outside every member.

### The door is written down twice

A zone with the api role says what other packages may reach. The exports field in package.json says what they can actually import. Nothing keeps the two in sync, so trueup compares them:

```
every-api-zone-is-exported                  3 errors
    packages/drifted/package.json  exports ./vet, which no api zone covers
    packages/drifted/package.json  zone drifted/spare is a door that package.json does not export
    packages/widened/package.json  zone widened/api covers packages/widened/src/warrants.ts, which package.json does not export
```

- **The first finding** is about imports that resolve perfectly well and are refused all the same.
- **The second** is a door nobody outside the workspace can walk through, because the file is not published.
- **The third** is how a package quietly comes open. Its api zone grew by one pattern, so every package with a grant can now reach that file directly, past the barrel.

The check reports only what it can prove. A member with no package.json, or none with an exports field, gets no finding. A wildcard subpath such as ./features/* names no single file, and one such as ./dist/index.js names a file the analysis never reads. With either of them in the list, only the first kind of finding is reported.

You can also let trueup derive the door, so there is one list and nothing left to drift:

```ts
// packages/shared/trueup.config.ts
export default defineMember({
  doorsFromExports: true,
  zones: [{ name: "inside", patterns: ["src/**"] }],
});
```

Every file named in exports goes into an api zone ahead of your own. This only works where exports points at source, not at build output. Setting it beside an api zone you wrote yourself is refused.

### A grant with no dependency

Delete the last import of a package, and the dependency usually goes with it. The grant stays open, and nothing would refuse an import that walked back through it. So trueup reports a grant that nothing backs:

```
every-grant-has-a-dependency                1 error
    packages/web/trueup.config.ts  allows ui, but package.json does not depend on @grants/ui
```

A member with no package.json, or one depending on no package in the workspace, is wired some other way. Nothing is said about its grants.

The other direction, an import of a package that is not a dependency, is what fallow's [unlisted-dependencies](/integrations/linters/) reports.

### Rules that belong to one package

A member also takes [seams](/checks/seams/), [isolate](/checks/isolation/), [rules](/checks/custom-rules/) and [maxFilesPerDirectory](/checks/placement/#directory-size). Each of them then holds for this package alone. Import defineMember and defineRule from `@vismek-solutions/trueup`.

```ts
// apps/web/trueup.config.ts
export default defineMember({
  maxFilesPerDirectory: 30,
  zones: [
    { name: "model", patterns: ["src/model/**"] },
    { name: "view", patterns: ["src/view/**"] },
  ],
  seams: [{ generic: "view", domain: ["model"] }],
  rules: [
    defineRule("one-declaration-per-file", (project) =>
      project.files
        .filter((file) => project.declarationsIn(file).length > 1)
        .map((file) => ({ message: `${project.relative(file)} declares more than one thing`, file })),
    ),
  ],
});
```

A member's rule sees only its own package, and it is written as if the package stood alone. Its zones go by their short names there, so write view and not web/view, which matches nothing.

The finding carries the package's name in front, so two packages can hold a rule of the same name:

```
web/one-declaration-per-file                1 error
    apps/web/src/view/chip.ts  apps/web/src/view/chip.ts declares more than one thing
```

A rule that spans packages belongs in the root config. There it gets the whole project, and zone names such as web/view.
