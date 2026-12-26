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

The tool follows the chain of re-exports back to the declaring file, which is where the thing you imported is actually written. The rule is judged there. Here shared only passes priceOf on, and the engine may not reach domain, where it is written.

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

Every consumer of that package then looks identical. A rule saying that components may not touch warrants matches all of those imports or none of them, and neither is the truth.

On a real monorepo, the same rule written both ways:

| anchored on | result |
|---|---|
| the file that declares the symbol | the four component files that reach `warrants.ts` |
| the module the import statement named | nothing at all |

The second row is where import-graph tools sit, including the ones that resolve the barrel perfectly well.

Between the packages of a monorepo trueup turns this around on purpose, and the rule is [judged on the module](/concepts/monorepos/#judged-on-the-module-you-imported).

## Zones that depend on each other

This check needs no configuration, and it runs whether or not you wrote a single boundary.

Say catalog imports from checkout, and checkout imports back from catalog. Neither one can then be read, tested, moved or deleted on its own. The same tangle can close through a third zone or a fourth, where no single pair of them looks wrong.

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

The first, ignoreTypeOnly, lets an import through when it is marked with the word type. A component that mentions an order type in a function signature costs nothing when the program runs. One that calls a function from your business rules does, and that is still refused.

The second sets the anchor to the imported module. The rule then judges the file that the import statement names, and not the file where the name is written. Use it to close off a whole zone, barrel and all, such as a sibling app.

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

Frameworks invent import names that exist only at build time. The name astro:content is not on disk and never will be, so it fails every-import-resolves the way any typo would.

Name it here and it counts as external instead, meaning it comes from outside your code and is not expected to resolve to a file.

```ts
externals: ["astro:*", "virtual:*", "#imports"]
```

- **Most projects need none of this.** Path aliases from tsconfig.json are followed automatically, and stylesheets, images and JSON already count as external.
- **A star matches any run of characters, slashes included.** These are import names rather than paths, so virtual:* covers virtual:site/heading too.
- **An import that starts with a dot or a slash is never external**, whatever the pattern says.
- **An import that leads to a real file is never hidden.** It is checked as usual, even when a pattern matches your own path alias.
- **Keep each pattern narrow.** A typo behind your alias leads to no file, so a pattern that matches the alias lets the typo pass.
