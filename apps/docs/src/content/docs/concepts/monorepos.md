---
title: Monorepos
description: The root config names your packages, and each package names its own zones and what it may reach.
claims:
  - every-api-zone-is-exported#the-door-is-written-down-twice
  - every-grant-has-a-dependency#a-grant-with-no-dependency
---

In a monorepo the root config only names your packages. Each package then names its own [zones](/concepts/zones/) and what it may reach, in a file beside its own code.

```yaml
# trueup.yaml
format: 1
members: [packages/*, apps/*]
```

A package named there is a member. The file with its rules is its rulebook, and the config at the root is a rulebook too.

## Starting from the workspace

You do not have to write those files yourself:

```sh
npx trueup init
```

It reads pnpm-workspace.yaml, or the workspaces field in package.json. Then it writes the root config and a rulebook for every package it finds. All of it is a draft, and yours to change.

```
wrote trueup.yaml
wrote apps/web/trueup.yaml
wrote packages/lib/trueup.yaml
wrote packages/ui/trueup.yaml

members   packages/* · apps/*
runners   oxlint, over packages · apps only

no zone   e2e
          source no member claims; give it zones in the root config, or it fails as
          unclassified and your linters never see it
```

Act on the block headed no zone first. Init cannot know what the e2e directory is, so it writes no zone for it. Until you give it one, every file in it fails the check.

## What init writes for each package

Each member rulebook comes out with its zones and its allow list. The patterns count from the package's own folder.

```yaml
# apps/web/trueup.yaml
format: 1
allow:
  - lib
zones:
  - name: pages
    patterns:
      - src/pages/**
  - name: evals
    patterns:
      - evals/**
  - name: app
    patterns:
      - "**"
```

The allow list starts out as the workspace dependencies the package already declares. After that it is yours to keep, and [a check](#a-grant-with-no-dependency) reports an entry that package.json no longer backs.

A package whose package.json names its [barrel](/concepts/boundaries/) in exports gets that file as an api zone. That zone is the package's door, so a grant opens it rather than the whole package.

```yaml
# packages/lib/trueup.yaml
format: 1
zones:
  - name: api
    patterns:
      - src/index.ts
      - src/vet/index.ts
    role: api
  - name: domain
    patterns:
      - src/domain/**
  - name: vet
    patterns:
      - src/vet/**
```

This works only when exports names a source file. When it names build output, such as a file in dist, init writes no api zone and does not say so. Write that zone yourself.

A package with no api zone has no door, so a grant opens all of it. Adding the first door closes everything else in that package at the same moment. Any package that was reaching past it then starts failing, so expect errors in files you did not edit.

## What a member may reach

Nothing, until it says so. A member reaching another member it did not name is an error.

```yaml
# apps/web/trueup.yaml
format: 1
allow: [lib]
zones:
  - name: pages
    patterns: [src/**]
```

Naming lib there opens lib's api zones and nothing else. If lib had no api zone, all of lib would be open. The entry holds for every zone of web, unless you [name the zones it is for](#opening-a-package-to-some-zones-only).

So one of the two imports in this file gets past the check, and one does not.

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

An import that ends in build output is not judged. The run names such packages in a notice, and [one entry in tsconfig.json](#a-package-whose-exports-name-build-output) brings them back under the rules.

Between members, only the module you import counts, not the file that declares the name. Inside one package the rule still [follows the name](/concepts/boundaries/#the-rule-follows-the-name-you-import) to its declaring file.

## Adding a package later

A new package is written in this order, because the root config is the only place that says which packages exist.

1. **Name its folder under members in the root config.** A folder that one of the patterns already covers needs no change there.
2. **Write the package's own rulebook.** It comes before any other file in the new folder, because a member without a rulebook stops the check for every package.
3. **Write the code.** The rules then hold from the first file on.

When an agent adds the package, [the guard](/agents/protection/) asks you about both rulebooks. In a permission mode that asks you nothing it refuses them, so write those two files yourself in that case.

A rulebook in a folder that members does not name holds nothing. The run reports it under every-file-belongs-to-a-zone, so it cannot go unnoticed.

## When the workspace needs more

### The files in TypeScript

Each of these files can also be a trueup.config.ts, both [at the root](/reference/config/#the-config-as-typescript) and [in a package](/reference/config/#members). The two forms can mix. A root in YAML can have a package whose rulebook is TypeScript, and the other way round.

### A package whose exports name build output

When the exports of a package name a file in dist, importing it by name leads there. trueup does not read build output, so no allow list can refuse that import. The top of the report says so, and the exit code stays the same:

```
notice    imports of lib lead to files this run does not read, such as packages/lib/dist/index.js, so no rule judges them. Map each package name to its source under paths in tsconfig.json.
```

This entry leads the name to the source, and the import is judged like any other:

```json
{
  "compilerOptions": {
    "paths": { "@shop/lib": ["./packages/lib/src/index.ts"] }
  }
}
```

- **The nearest tsconfig.json counts.** When the importing package has one of its own, that file needs the entry too, or an `extends` that brings it in.
- **TypeScript follows the entry as well.** Run your type check after adding it.

### Packages at any depth

Under members, a pattern reaches only as many folders down as it has parts. When your workspace file uses two stars, init therefore writes the packages one by one:

```yaml
# trueup.yaml
format: 1
members:
  - packages/lib
  - packages/web/app
```

A package you add later needs an entry of its own in that list.

One package may also lie inside another. Name both of them, and each file belongs to the innermost package that holds it. The rules of the outer package, its file limit included, do not hold in there.

### Two packages with one folder name

A member is named after its own folder. So packages/admin/app and packages/web/app would both be called app, and a rule naming app could mean either one. The root config tells them apart, and init writes such names for you:

```yaml
# trueup.yaml
format: 1
members:
  - packages/*/app
memberNames:
  packages/admin/app: admin-app
  packages/web/app: web-app
```

From then on you write the new name wherever you would write the folder name. That means the allow list of another package, and every rule in the root config. Reports use it too.

### Leaving a package out

An exclamation mark in front of a pattern leaves the folders it names out of the members. The package then needs no rulebook. Its code is still part of your project, so give it one zone in the root config:

```yaml
# trueup.yaml
format: 1
members: [packages/*, "!packages/old"]
zones:
  - name: old
    patterns: [packages/old/**]
```

Keep the quotes, because an exclamation mark means something else in YAML. Use the mark this way only under members. A zone reads it differently, and has [its own way to leave files out](/concepts/zones/#leaving-files-out-of-a-zone).

### Boundaries inside one package

A package can also keep its own zones apart:

```yaml
# packages/lib/trueup.yaml
format: 1
zones:
  - name: api
    patterns: [src/index.ts]
    role: api
  - name: domain
    patterns: [src/domain/**]
  - name: engine
    patterns: [src/engine/**]
boundaries:
  - from: domain
    allow: []
```

Such a boundary can name only the package's own zones, and it judges only imports that stay inside the package. To open another package, use the [allow list of the member](#what-a-member-may-reach).

### Opening a package to some zones only

A plain name under allow opens the other package to every zone of this one. When only some zones should reach it, write the package and those zones:

```yaml
# apps/web/trueup.yaml
format: 1
allow:
  - package: lib
    for: [pages]
zones:
  - name: pages
    patterns: [src/pages/**]
  - name: db
    patterns: [src/db/**]
```

The same import now passes in a page and is refused in the database code:

```
every-import-respects-its-zone-boundary     1 error
    apps/web/src/db/orders.ts:1:10  is web/db and may not reach lib/api: formatMoney from packages/lib/src/index.ts
```

- **Name every zone that needs the package.** A zone for tests counts too, when its tests import the package directly.
- **Each name has to be a zone of this package.** The config is refused otherwise, so a typing mistake cannot pass unseen.
- **Give each package one entry.** A second entry beside one with zones is refused, because the two could say different things.

### Forbidding a package something from the root

A member can grant itself anything, so a member's own word is not a rule. The root writes the prohibitions no member may lift:

```yaml
boundaries:
  - from: web
    allow: []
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

Please do not export a file only to close the third finding, because that opens it to every reader. When only the package itself reads the file, give it a zone without the role. List that zone before the api zone, since the first match counts:

```yaml
# packages/widened/trueup.yaml
format: 1
zones:
  - name: inner
    patterns: [src/warrants.ts]
  - name: api
    patterns: [src/**]
    role: api
```

When the api zone has a boundary of its own, add the new zone to its allow list.

The inner zone must not read the api zone in return, because the two would then form an import cycle. So a helper that both use moves into the inner zone.

One entry in exports that names build output or uses a wildcard switches off the second and the third finding for the whole package. A package without an exports field is not compared at all.

You can also let trueup derive the door, so there is one list and nothing left to drift:

```yaml
# packages/shared/trueup.yaml
format: 1
doorsFromExports: true
zones:
  - name: inside
    patterns: [src/**]
```

This only works where exports points at source, not at build output. The derived zone is called api and has the api role. Remove your own api zone, and give no other zone that name, because the config is refused otherwise.

### A grant with no dependency

Delete the last import of a package, and the dependency usually goes with it. The grant stays open, and nothing would refuse an import that walked back through it. So trueup reports a grant that nothing backs:

```
every-grant-has-a-dependency                1 error
    packages/web/trueup.yaml  allows ui, but package.json does not depend on @grants/ui
```

A package that depends on no other package of the workspace is never reported. So when you remove its last such dependency, empty its allow list yourself.

The other direction, an import of a package that is not a dependency, is a finding of [fallow](/integrations/linters/#handing-the-rest-to-fallow).

### Rules that belong to one package

A member also takes [seams](/checks/seams/), [isolate](/checks/isolation/), [rules](/checks/custom-rules/) and [maxFilesPerDirectory](/checks/placement/#directory-size). Each of them then holds for this package alone.

```yaml
# apps/web/trueup.yaml
format: 1
maxFilesPerDirectory: 30
zones:
  - name: model
    patterns: [src/model/**]
  - name: view
    patterns: [src/view/**]
seams:
  - generic: view
    domain: [model]
```

In a package's own rulebook, zones go by their short names. Write view and not web/view, which matches nothing there. A rule that spans packages belongs in the root config, where the same zone is called web/view.
