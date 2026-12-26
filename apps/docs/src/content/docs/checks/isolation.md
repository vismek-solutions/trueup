---
title: Sibling directories
description: One rule keeps a row of look-alike directories from reaching into each other.
claims:
  - no-sibling-directory-reaches-another
  - no-file-sits-loose-beside-a-group#files-that-sit-beside-the-group
---

Picture a directory for each route in your app: src/routes/catalog, src/routes/checkout, src/routes/account. None of them should know about any other.

One rule says that for the whole row. A route someone adds tomorrow is covered the moment its directory exists, with no change to your config.

## Declaring a group

```ts
export default defineConfig({
  zones: [{ name: "routes", patterns: ["src/routes/**"] }],
  isolate: [{ siblings: "src/routes/*", except: ["_shared"] }],
});
```

The star names the group. Every directory it matches becomes an island, whose files may import each other and may not reach a sibling. Everything outside the group stays open to them, as far as your [boundaries](/concepts/boundaries/) allow.

The except list names the directory the group shares, and code that several routes need goes there. It holds directory names rather than paths, so _shared means src/routes/_shared.

### Groups inside a group

More than one star is allowed, and each combination is its own island. The pattern `apps/*/src/routes/*` keeps ui/catalog apart from ui/checkout and from web/catalog, in every app at once.

A second rule one level down keeps the parts inside each route apart the same way. Its pattern leaves out the shared directory, whose subdirectories would otherwise become islands too:

```ts
isolate: [
  { siblings: "src/routes/*", except: ["_shared"] },
  { siblings: "src/routes/!(_*)/*", except: ["_shared"] },
]
```

A pattern that matches no directory at all is an error rather than a quiet pass.

### An order among the shared directories

A group often shares more than one directory. Routes may all reach _shared for helpers and _state for what they hold between visits. Listed as names, those two may also reach each other.

To say which shared directory stands under which, write the entry as an object. Its allow list names the shared directories it may reach, as patterns.

```ts
isolate: [{ siblings: "src/routes/*", except: ["_shared", { shared: "_state", allow: [] }] }]
```

Now _state reaches no other shared directory, while _shared, still a bare name, reaches every one of them. The routes reach both as before.

```
no-sibling-directory-reaches-another        1 error
    src/routes/_state/store.ts:1:10  is _state, shared with no reach into what else is shared, and may not reach _shared: money from src/routes/_shared/money.ts
```

To fix one, move the reaching code into the directory it reached, or into one allowed to reach both. Adding the reached directory to the allow list makes the finding go away and gives up the order you wrote.

When a directory matches more than one entry, the first one wins. Put a narrow object entry before a wide pattern, or the wide pattern quietly gives it the full reach.

### Leaving one name out of a list

A naming convention can cover one directory too many. Say every directory with an underscore in front is shared, and _private is not. Put an exclamation mark in front of the part that must not follow, in round brackets:

```ts
isolate: [{ siblings: "src/routes/*", except: ["_!(private)"] }]
```

The allow list and the wiring list take the same form.

## What it reports

```
no-sibling-directory-reaches-another        2 errors
    src/routes/account/orders/history.ts:1:10  is account and may not reach sibling catalog: price from src/routes/catalog/price.ts
    src/routes/checkout/page.ts:1:10  is checkout and may not reach sibling catalog: price from src/routes/catalog/price.ts
```

Depth does not matter. A file at src/routes/account/orders/history.ts still counts as account.

The parent directory is in no group, so src/routes/index.ts may import every route. Holding the group together is what a parent is for.

### Files that sit beside the group

A file directly in src/routes belongs to no island and may reach into every route. That is right for the index file, whose job is the group. It is not what you want for a helper that ended up there because nobody decided where it went.

The wiring list says which files may sit there, and writing it down turns this question on. An empty list allows none.

```ts
isolate: [{ siblings: "src/routes/*", except: ["_shared"], wiring: ["**/index.ts"] }]
```

```
no-file-sits-loose-beside-a-group           2 errors
    src/routes/formatMoney.ts  sits beside the siblings `src/routes/*` rather than in one of them
    src/routes/orderStatus.ts  sits beside the siblings `src/routes/*` rather than in one of them
```

Move each one into the route that uses it. If several routes use it, move it out of the parent entirely. The wiring list is for a file that assembles the group, not for one you have not found a home for yet.

### Asking one file where it stands

A run reports the imports that already exist. To ask before writing one, name the file:

```sh
npx trueup explain src/routes/account/orders/history.ts
```

```
<answer>
<paths>
* src/routes/account/orders/history.ts
</paths>
<zone>routes</zone>
<may-reach>
* routes
</may-reach>
<siblings group="src/routes/*" part="account">
<kept-apart-from>every other part of src/routes/*, except the ones in may-reach-shared</kept-apart-from>
<may-reach-shared>
* _shared
</may-reach-shared>
</siblings>
</answer>
```

The zone answer and the siblings answer are separate, and both bind. Every route here sits in the same zone, so the zone alone would let this file reach all of them.

A shared directory is listed before it holds a file, under the name you gave it in the except list.

## Fixing one

When a run says one route reached into another, move the code they share into the shared directory and import it from there.

Please do not add the reached route to the except list. The finding goes away and the tangle stays where it was. That list is for a directory the whole group is meant to share, such as _shared, and little else.
