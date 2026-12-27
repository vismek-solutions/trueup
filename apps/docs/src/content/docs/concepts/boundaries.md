---
title: Boundaries
description: A boundary says which zones a zone may reach, anchored on the file where a name is really written.
claims:
  - every-import-respects-its-zone-boundary
  - no-zones-form-a-cycle#zones-that-depend-on-each-other
---

A boundary is a note saying which [zones](/concepts/zones/) a zone is allowed to reach.

```ts
boundaries: [{ from: "engine", allow: ["shared"] }]
```

That says the engine may reach shared. Anything you leave off the list is refused.

- **A zone may always reach itself**, so it never has to name itself.
- **A zone with no boundary is unrestricted**, so you can add these one zone at a time.

## The rule follows the name you import

Most projects have a barrel: a file, usually index.ts, that re-exports its neighbours so people can import from one place. An import from a barrel can be refused even when the barrel itself sits in a zone you allowed:

```
every-import-respects-its-zone-boundary     1 error
    src/engine/total.ts:1:17  is engine and may not reach domain: priceOf from src/domain/price.ts through src/shared/index.ts
    ────────
    Code in one zone reached a symbol declared in a zone it may not reach.

    Do this:
    - Move the code to a zone that may reach the target.
    - Or move what the caller needs to a zone the caller may reach.
    - Run `trueup explain <file>` to see what a file may reach.

    Not the fix: widening the rule so the edge becomes legal.
```

trueup follows the re-exports back to the file where the name is really written, and judges the rule there. Here shared only passes priceOf on. It is written in domain, which the engine may not reach.

### What counts as reaching

A file reaches another one even when it uses nothing from it. Passing a name on counts, and so does an import that only runs the file. Both of these are refused in the engine unless its rule allows the zone they point at:

```ts
export { price } from "../pricing/price"
import "../pricing/register"
```

### Why barrels break other tools

A tool that reads import statements sees the module a statement names, and nothing behind it:

```ts
import { Warrant } from "@app/shared"
```

Every file that imports from that package then looks the same. A rule saying that components may not touch warrants matches all of those imports or none of them, and both answers are wrong.

Between the packages of a monorepo, trueup judges [the module you import](/concepts/monorepos/#what-a-member-may-reach) on purpose.

## Zones that depend on each other

This check needs no configuration, and it runs whether or not you wrote a single boundary.

Say catalog imports from checkout, and checkout imports back from catalog. Neither one can then be tested, moved or deleted on its own. The same circle can close through a third or a fourth zone, where no pair of them looks wrong.

```
no-zones-form-a-cycle                     2 errors
    zones catalog and checkout form an import cycle
    zones billing, invoice and ledger form an import cycle
```

Adding a boundary does not break a cycle, because the imports themselves have to change. Decide which zone owns the thing they share, and let the others depend on it in one direction. If no zone owns it, move it to a new zone that all of them may reach.

## When the project needs more

### Two options on a boundary

```ts
boundaries: [
  { from: "components", allow: ["hooks"], ignoreTypeOnly: true },
  { from: "app", allow: ["api"], anchor: "imported-module" },
]
```

- **ignoreTypeOnly** lets an import through when it is marked with the word type. Such an import costs nothing when the program runs. An import of real code is still refused.
- **anchor** with the value shown judges the file that the import statement names, and not the file where the name is written. Use it to close off a whole zone, barrel and all, such as a sibling app.

Neither option reaches a package from npm. Such a package lies in no zone, so no boundary can refuse it.

### Traffic no rule refuses

A pair of zones nobody has written a rule about passes every run, whether you meant it or not. Before you write more boundaries, ask which pairs those are:

```sh
npx trueup explain --ungoverned
```

```
<about>
Every pair below carries traffic that no boundary rule refuses, so none of it is a violation.
A heavy pair is either the architecture nobody wrote down or a hole nobody noticed, and only
reading it tells you which. Counted by the zone that declares the symbol, not the module named.
</about>

<ungoverned>
* app → domain, 3 edges
* app → engine, 2 edges
* domain → engine, 2 edges
* spec → engine, 2 edges
* domain → shared, 1 edge
no rule speaks about these pairs
</ungoverned>

<allowed>
* engine → shared, 2 edges
a rule permits these, so someone decided
</allowed>

<silent>
* spec
* domain
* shared
* app
no boundary rule starts from these, so they may reach anything
</silent>
```

Read the first list from the top, since the heaviest traffic comes first. An edge is one name imported by one file.

### Imports your build tool supplies

Some frameworks supply import names that exist only at build time, such as astro:content. There is no file behind such a name, so it fails every-import-resolves the way a typo would.

Name it here, and trueup no longer expects a file:

```ts
externals: ["astro:*", "virtual:*", "#imports"]
```

- **Most projects need none of this.** Path aliases from tsconfig.json are followed automatically, and stylesheets, images and JSON already count as external.
- **A star matches any run of characters, slashes included.** These are import names rather than paths, so virtual:* covers virtual:site/heading too.
- **An import that starts with a dot or a slash is never external**, and one that leads to a real file is always checked.
- **Keep each pattern narrow.** When a pattern also matches your own path alias, a typo behind that alias passes.
