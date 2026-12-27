---
title: Placement
description: Where a file belongs, judged by who uses it, and when a directory has turned into a drawer.
claims:
  - no-directory-holds-too-many-files#directory-size
  - no-value-is-declared-away-from-its-only-consumer#colocation-code-with-only-one-customer
  - no-export-exists-only-for-a-test#exports-that-exist-only-for-a-test
  - no-file-serves-two-readerships#one-file-answering-to-two-audiences
  - no-test-reaches-an-internal#tests-that-reach-an-internal
---

These checks ask whether code sits in the right place: near the code that uses it, and in a folder that still holds one idea. Each one is off until you turn it on.

If a report sent you here, find its claim in this list:

- **Colocation.** [Code with only one customer](#colocation-code-with-only-one-customer) explains `no-value-is-declared-away-from-its-only-consumer`.
- **Tests.** [Exports that exist only for a test](#exports-that-exist-only-for-a-test) explains `no-export-exists-only-for-a-test`, and [tests that reach an internal](#tests-that-reach-an-internal) explains `no-test-reaches-an-internal`.
- **Two audiences.** [One file answering to two audiences](#one-file-answering-to-two-audiences) explains `no-file-serves-two-readerships`.
- **Directory size.** [A folder with too many files](#directory-size) explains `no-directory-holds-too-many-files`.

## Colocation: code with only one customer

Say exactly one other [zone](/concepts/zones/) uses a value. Then that value is not shared code. It is that zone's code, sitting in the wrong place.

Two kinds of zone use other zones' code without being where it belongs: your tests, and the files that put the app together. Give both a [role](/concepts/zones/#roles) first, because a zone with a role never counts as a customer. In the shop project from [getting started](/start/getting-started/), these are the two lines that change:

```ts
{ name: "spec", patterns: ["**/*.test.ts"], role: "tests" },
{ name: "app", patterns: ["src/**"], role: "wiring" },
```

Then turn the check on:

```ts
colocation: true,
```

Three findings come back:

```
no-value-is-declared-away-from-its-only-consumer  3 errors
    src/api/money.ts  declares 2 exports, all used only by src/components/CartRow.tsx, so the file is in the wrong directory rather than the declarations
    src/components/CartRow.tsx  declares CartRow, used only by src/hooks/useCart.ts, so the file is in the wrong directory rather than the declaration
    src/domain/order.ts  declares isSettled, used only by server/routes.ts
```

Without the roles there are five. The badge component and the cart hook join the list, because only src/main.ts imports them.

What the finding says decides what moves:

- **The file is in the wrong directory.** Its one customer is all that reads it. Move the file there, and everything reported on it closes.
- **Only a declaration is named, like isSettled.** The file holds something else as well, so the file stays. Move that declaration into its customer, here the server.

If a second customer turns up later, move the code back then.

It also works the other way round. When a change removes one of two customers, the finding appears in a file nobody edited. The code there was fine until then, and now it belongs to the customer that is left.

### When a reader stays behind

Both findings here name one more reader of the value:

```
no-value-is-declared-away-from-its-only-consumer  2 errors
    src/domain/order.ts  declares isSettled, used outside its zone only by server/routes.ts, and inside its zone as well
    src/domain/receipt.ts  declares lineFor, used only by server/routes.ts, and by this file as well
```

- **Inside its zone as well.** Another file of the domain zone uses isSettled. After a move to the server, that file would reach across a boundary, which is a second finding. Check what the zone may reach before you move anything. Often it is better to work the value out inside its one outside customer, and then there is nothing left to place. When both sides really need the same code, give it a small zone of its own that both may reach. That works as long as the code needs nothing from the zone it leaves.
- **By this file as well.** Another declaration in the same file uses lineFor, and would have to import it straight back. Move that declaration along with it, or leave both where they are.

A finding can say both. The zone then often reads the value through that neighbour in the file. Moving the two together does not help in that case, since the zone would reach across the boundary for the neighbour instead.

### How types are counted

A type is never reported. It can be used constantly without being imported, because reading a field off a value uses that field's type and names nothing:

```ts
record.exports[0].form
```

Counting imports would name one customer where there are several. A name declared as both a value and a type counts as the value.

A type import does count as a reader of the value the type is built from:

```ts
export const currencySchema = z.enum(["eur", "usd"]);

export type Currency = z.infer<typeof currencySchema>;
```

The server parses its input with currencySchema, and the web only ever names Currency. That makes two customers. Currency cannot be declared anywhere currencySchema is not, so the web needs the schema to stay where it is.

A reader counted this way never writes the name of the value. The finding then lists what each reader imports, so you can check the number:

```
no-value-is-declared-away-from-its-only-consumer  2 errors
    src/domain/money.ts  declares currencySchema, used only by server (2 files), and by this file as well:
        - currencySchema in src/server/routes.ts
        - Currency in src/server/checkout.ts
```

### When no move closes it

Sometimes a second zone reads the value and does not count, because it has a role. The finding says so:

```
no-value-is-declared-away-from-its-only-consumer  1 error
    src/domain/vetting.ts  declares judgeVet, used only by server/routes.ts, while app reads it too but is wiring, so it does not count
```

The server stays the only counted reader wherever judgeVet sits, so a new home elsewhere closes nothing. Two things do:

- **Look at the reader with the role first.** An app root that owns a loop of its own is doing more than wiring. Move that loop into a zone that counts. It becomes a second reader, and the value stays where it is.
- **Otherwise the value belongs to the customer named.** Move it there. When the reader with the role is a test, only this move closes the finding, and the test imports the value from its new place.

Some customers must not own the value, a test harness or a downstream app for instance. Give the value a shared home anyway. The finding stands after that, so [accept it into the baseline](/agents/baseline/).

### A layer that serves one layer

Some projects split by kind rather than by feature. Components sit in one folder, routes in another, and every component is there so that a route can use it. Counting zones then says each component has a single customer, which is true and useless:

```
no-value-is-declared-away-from-its-only-consumer  6 errors
    src/components/badge.ts  declares renderBadge, used only by src/routes/home/page.ts, so the file is in the wrong directory rather than the declaration
    src/components/button.ts  declares renderButton, used only by routes (2 files), so the file is in the wrong directory rather than the declaration
    src/components/chip.ts  declares renderChip, used only by routes (2 files), so the file is in the wrong directory rather than the declaration
    src/components/layout.ts  declares renderLayout, used only by routes (3 files), so the file is in the wrong directory rather than the declaration
    src/components/pair.ts  declares 2 exports, all used only by routes (2 files), so the file is in the wrong directory rather than the declarations
    src/components/user-card.ts  declares renderUserCard, used only by routes (2 files), so the file is in the wrong directory rather than the declaration
```

A role on the routes zone would be untrue, because that zone owns real code. Mark the zone that declares the components as shared instead:

```ts
{ name: "components", patterns: ["src/components/**"], shared: true },
```

The check then counts parts of the consumer rather than zones. Where [sibling isolation](/checks/isolation/) keeps each route directory apart, a route is a part:

```ts
isolate: [{ siblings: "src/routes/*" }],
```

```
no-value-is-declared-away-from-its-only-consumer  3 errors
    src/components/badge.ts  declares renderBadge, used only by src/routes/home/page.ts, so the file is in the wrong directory rather than the declaration
    src/components/pair.ts  declares 2 exports, all used only by src/routes/users (2 files), so the file is in the wrong directory rather than the declarations
    src/components/user-card.ts  declares renderUserCard, used only by src/routes/users (2 files), so the file is in the wrong directory rather than the declaration
```

The components that more than one part reads have dropped off. What stands belongs inside one route: the user card file is read twice and never leaves the users route. Without an isolation rule, each reading file is a part.

A component that another component uses is never reported in a shared zone. The layer needs it as well, so no route could hold it for both. The same goes for a component that a neighbour in its own file uses, as long as that neighbour stays in the layer.

Use this only for a layer written to serve the layer above it. A package that several products share is a different thing. Marked as shared, it hides the finding you most want from it: one product's code sitting in the shared package.

### Readers that may not reach each other

Two features can need the same helper while [sibling isolation](/checks/isolation/) keeps them apart. The features are then its only customer, and still no feature can hold it for the other. The finding names the rule that stands between them:

```
no-value-is-declared-away-from-its-only-consumer  1 error
    src/core/customer.ts  declares customerName, used only by features (2 files), which `src/features/*` keeps apart
```

Two setups give such a helper a home. What the helper is for decides between them.

- **It sits in a layer written to serve the features.** Mark that zone as [shared](#a-layer-that-serves-one-layer). Each feature then counts as a reader of its own, so the helper has two customers and stays where it is.
- **It belongs to the features and to nothing else.** Move it into a directory beside them that every feature may reach, and name that directory in the except list:

```ts
isolate: [{ siblings: "src/features/*", except: ["_shared"] }],
```

A helper that only one feature reads never gets this message. The check still asks you to move it into that feature.

### A layer that keeps the database to itself

In many projects every query sits in a data layer, so that nothing else talks to the database. Most queries serve a single feature. The check then asks you to move each one, also when the layer is shared:

```
no-value-is-declared-away-from-its-only-consumer  3 errors
    src/data/label.ts  declares orderLabel, used only by src/features/orders/page.ts, so the file is in the wrong directory rather than the declaration
    src/data/orders.ts  declares ordersOf, used only by src/features/orders/page.ts, so the file is in the wrong directory rather than the declaration
    src/data/users.ts  declares usersOf, used only by src/features/users/page.ts, so the file is in the wrong directory rather than the declaration
```

Here the features may reach the data zone, and the database client is one of its files. Nothing says that a feature may not use the client, so a move looks fine.

A boundary says it. Give the client a zone of its own, and leave that zone off the list of the features:

```ts
zones: [
  { name: "client", patterns: ["src/data/client.ts"], shared: true },
  { name: "data", patterns: ["src/data/**"], shared: true },
  { name: "features", patterns: ["src/features/**"] },
],
boundaries: [
  { from: "features", allow: ["data"] },
  { from: "data", allow: ["client"] },
],
```

No file has to move. A query inside a feature would now cross a boundary, so the check leaves the queries where they are:

```
no-value-is-declared-away-from-its-only-consumer  1 error
    src/data/label.ts  declares orderLabel, used only by src/features/orders/page.ts, so the file is in the wrong directory rather than the declaration
```

The label stands for a good reason. It imports nothing, so the orders feature can hold it. The same works for any layer that keeps something to itself, not only for a database.

What to know before you rely on it:

- **Everything that moves along counts.** The check follows the imports of the value, and those of the private code it uses in its own file.
- **A driver from npm has no zone.** A query that imports the driver directly is still reported. Put the driver behind a client file of your own.
- **The client zone has to be shared.** The check then counts the files that use the client. Without the mark it counts zones, and the data zone is the only one that ever uses it.
- **Rules between packages do not count.** Neither does any other boundary [anchored on the imported module](/concepts/boundaries/#two-options-on-a-boundary).

Use this when the layer is a decision you stand behind. If a feature may just as well talk to the database, move its queries into it, and each feature then holds all of its own code.

## Exports that exist only for a test

This check comes with the [colocation switch](#colocation-code-with-only-one-customer), as soon as a zone has the tests [role](/concepts/zones/#roles). It reports private code that was made public so a test could reach in.

```
no-export-exists-only-for-a-test          3 errors
    src/case/anchor.ts   exports EPOCH_START, which only tests use
    src/case/prompt.ts   exports CAST_RULES, which only tests use
    src/access/gate.ts   exports resourceAccess, which only tests use
```

Test the behaviour through the code that production calls, and make the export private again.

A helper that exists to serve tests belongs in the tests zone. When your tests stand beside the code, that zone usually matches test files only. Give it one more pattern, and name your helpers to match:

```ts
{ name: "spec", patterns: ["**/*.test.*", "**/*.fixture.*"], role: "tests" }
```

Please do not add a caller in production code so that the export has one. The finding goes away, and the codebase is worse than before.

### When production loads the whole module

An export is left alone when production reaches its whole module rather than a name inside it, as a lazy import does. Nothing in that import says which export is taken, so the tests cannot be called the only ones taking it.

## Tests that reach an internal

```ts
testInternals: true,
```

This reports a test that imports a symbol nobody outside the symbol's own directory calls.

```
no-test-reaches-an-internal                 1 error
    test/checkout.test.ts  reaches priceWithTax, an internal of src/checkout/tax.ts that only src/checkout/total.ts calls
```

priceWithTax exists because orderTotal in total.ts needed it. Fold it back in, and the checkout behaves the same while the test breaks. An agent that tidies the checkout later reads that red test as a mistake.

Drive the same cases through orderTotal, which is what production calls. When that is too expensive, let the symbol become a module with a caller of its own.

### What is never reported

- **A symbol in a zone with the wiring role.** A file that only puts the app together has no internals to protect.
- **A name that a zone with the api role passes on.** It is public, wherever it is declared.

With no zone carrying the tests role, the check warns instead, because it has nothing to judge.

## One file answering to two audiences

```ts
readerships: true,
```

Some files are two files wearing one name. Every export has readers, and still no reader ever wants both halves. This check sorts a file's exports by who reads them, and reports the file when the groups never meet.

```
no-file-serves-two-readerships              1 error
    src/shared/format.ts  serves 2 readerships that never meet, and only renderBadge can leave without taking anything else with it:
        - parseAmount from src/billing
        - renderBadge from src/inbox
```

Split the file, so that each half lives with its own readers. Which half leaves depends on what you find:

- **The finding names one that can leave.** Move that one. Here parseAmount goes through a private table in the file and renderBadge goes through nothing, so renderBadge leaves and the table stays.
- **Every export goes through one private object**, such as a client, a connection or a context. This is the case you will meet most often, and it is a question about the object. If you would be content to name it and let other files import it, give it a file of its own, and make each audience a file that reads it. If not, the exports are one unit, and you can [accept the finding](/agents/baseline/).
- **A group has one member.** Ask first whether its caller can work the value out from what it already holds. Then the value belongs inside that caller, and no new file is needed.

### When the finding names nothing that can leave

Either every group reaches something private in the file, or none of them does. When none does, either half may go first.

Where every export is built from one private object, any cut would have to make that object public. That is why the check names no direction there.

### What keeps two exports together

Two exports stay in one group when files in the same directory read both. They also stay together when one of them names the other in the same file. A type built from the type beside it cannot be moved away from it, and the same holds for a value built from a sibling.

Two exports that merely reach the same private third thing do not join. Sharing a helper is not the same as being one thing.

### What is left out of the count

- **Readers in a zone with a role.** The file that puts the app together uses both halves, so counting it would join every group and hide the split.
- **Files in a zone with a role.** Such a file answers to readers this check cannot see, so it is never reported.
- **An export nothing reads.** It does not form a group of its own.

Readers are grouped by directory. Grouping by zone would miss a split inside one zone. Grouping by file would report most files, since two exports are often read by two different files.

## Directory size

```ts
maxFilesPerDirectory: 12
```

A directory that keeps growing has stopped being one idea. An agent adding the twenty-first file to a folder has no way to notice that from inside the file it is writing.

```
no-directory-holds-too-many-files           2 errors
    src/adapters  holds 12 files, more than the 8 allowed
    src/claims  holds 11 files, more than the 8 allowed
    ────────
    A directory holds more files than the limit.

    Do this:
    - Group related files into a subdirectory that names what they share.
    - Move out the ones that never belonged here.

    Not the fix: raising the limit.
```

There is no default, because the right number depends on how you group files. A repository that gives each unit its own directory sits comfortably around 12. In a flat components folder with one file per component, 40 files are ordinary.

Start with a limit high enough that the first run shows you a handful of real cases instead of a wall of them. Then lower it as you fix them.

Ask before you write a file, and the answer says when its directory has no room left:

```sh
npx trueup explain src/adapters/cache.ts
```

```
<answer>
<paths>
* src/adapters/cache.ts
</paths>
<zone>adapters</zone>
<full-directory>
src/adapters holds 9 files, more than the 8 allowed, this file included
put it in a subdirectory with the files it belongs to, named for what they share
</full-directory>
<may-reach>
* ports
* adapters
</may-reach>
</answer>
```

New files that you name in one question count together. A zone whose pattern takes no subdirectory gets other advice, because the file would leave the zone there: move a file out first.

### When a flat folder is what you want

You have two honest answers. Set the number to 30 or 50, so the check still fires when a folder doubles. Or keep a low number and group the folder into subdirectories by feature, which is what the check is nudging you toward.

There is no exception list for the one directory that failed. The number is the whole point of the check, and exceptions would quietly turn it off.

### Which files count

The count takes the files directly in a directory, not those in its subdirectories. Files that match no zone count too, since a directory nothing has claimed is the likeliest dumping ground.
