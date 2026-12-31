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

## Colocation: code with only one customer

Say exactly one other [zone](/concepts/zones/) uses a value. Then that value is not shared code. It is that zone's code, sitting in the wrong place.

Two kinds of zone use other zones' code without being where it belongs: your tests, and the files that put the app together. Give both a [role](/concepts/zones/#roles) first, because a zone with a role never counts as a customer. In the shop project from [getting started](/start/getting-started/), these are the two zones that change:

```yaml
zones:
  - name: spec
    patterns: ["**/*.test.ts"]
    role: tests
  - name: app
    patterns: [src/**]
    role: wiring
```

Then turn the check on:

```yaml
colocation: true
```

Three findings come back:

```
no-value-is-declared-away-from-its-only-consumer  3 errors
    src/api/money.ts  declares 2 exports, all used only by src/components/CartRow.tsx, so the file is in the wrong directory rather than the declarations
    src/components/CartRow.tsx  declares CartRow, used only by src/hooks/useCart.ts, so the file is in the wrong directory rather than the declaration
    src/domain/order.ts  declares isSettled, used only by server/routes.ts
```

What the finding says decides what moves:

- **The file is in the wrong directory.** Its one customer is all that reads it. Move the file there, and everything reported on it closes.
- **Only a declaration is named, like isSettled.** The file holds something else as well, so the file stays. Move that declaration into its customer, here the server.

If a second customer turns up later, move the code back then.

The finding can also appear in a file nobody edited. A change took away one of its two customers, and now the code belongs to the one that is left.

### When a reader stays behind

Both findings here name one more reader of the value:

```
no-value-is-declared-away-from-its-only-consumer  2 errors
    src/domain/order.ts  declares isSettled, used outside its zone only by server/routes.ts, and inside its zone as well
    src/domain/receipt.ts  declares lineFor, used only by server/routes.ts, and by this file as well
```

- **Inside its zone as well.** After a move to the server, the domain file that uses isSettled may have to reach across a boundary. Often it is better to work the value out inside its one outside customer. When both sides really need the same code, give it a small zone of its own that both may reach.
- **By this file as well.** Another declaration in the same file uses lineFor, and would have to import it straight back. Move that declaration along with it, or leave both where they are.

### How types are counted

A type is never reported, because code can use one constantly without ever importing it.

A type import does count as a reader of the value the type is built from:

```ts
export const currencySchema = z.enum(["eur", "usd"]);

export type Currency = z.infer<typeof currencySchema>;
```

The server parses its input with currencySchema, and the web only ever names Currency. That makes two customers, because Currency has to stand beside the schema.

### When another reader does not count

Sometimes a second zone reads the value and does not count, because it has a role. The finding says so:

```
no-value-is-declared-away-from-its-only-consumer  1 error
    src/domain/vetting.ts  declares judgeVet, used only by server/routes.ts, while app reads it too but is wiring, so it does not count
```

- **Look at the reader with the role first.** An app root that owns a loop of its own is doing more than wiring. Move that loop into a zone that counts. It becomes a second reader, and the value stays where it is.
- **Otherwise move the value to the customer named.** A test then imports it from its new place.

Some customers must not own the value, a test harness for instance. Give the value a shared home anyway, and [accept the finding into the baseline](/agents/baseline/).

### A layer that serves one layer

Some projects split by kind rather than by feature. Components sit in one folder, routes in another, and every component is there so that a route can use it. Counting zones then says each component has a single customer, which is true and useless.

Mark the zone that declares the components as shared. The check then counts parts of the consumer rather than zones:

```yaml
zones:
  - name: components
    patterns: [src/components/**]
    shared: true
```

Where [sibling isolation](/checks/isolation/) keeps each route directory apart, a route is a part. Without such a rule, each file that reads the component counts as a part.

```yaml
isolate:
  - siblings: src/routes/*
```

What is still reported belongs inside one route:

```
no-value-is-declared-away-from-its-only-consumer  3 errors
    src/components/badge.ts  declares renderBadge, used only by src/routes/home/page.ts, so the file is in the wrong directory rather than the declaration
    src/components/pair.ts  declares 2 exports, all used only by src/routes/users (2 files), so the file is in the wrong directory rather than the declarations
    src/components/user-card.ts  declares renderUserCard, used only by src/routes/users (2 files), so the file is in the wrong directory rather than the declaration
```

A component that another component uses is never reported in a shared zone, since no route could hold it for both.

Use this only for a layer written to serve the layer above it. A package that several products share is a different thing. Marked as shared, it hides the finding you most want from it: one product's code sitting in the shared package.

### Readers that may not reach each other

Two features can need the same helper while [sibling isolation](/checks/isolation/) keeps them apart. The features are then its only customer, and still no feature can hold it for the other:

```
no-value-is-declared-away-from-its-only-consumer  1 error
    src/core/customer.ts  declares customerName, used only by features (2 files), which `src/features/*` keeps apart
```

What the helper is for decides where it goes:

- **It sits in a layer written to serve the features.** Mark that zone as [shared](#a-layer-that-serves-one-layer). Each feature then counts as a reader of its own.
- **It belongs to the features and to nothing else.** Move it into a directory beside them that every feature may reach, and name that directory in the except list:

```yaml
isolate:
  - siblings: src/features/*
    except: [_shared]
```

### A layer that keeps the database to itself

In many projects every query sits in a data layer, so that nothing else talks to the database. Most queries serve a single feature, so the check asks you to move each one. It cannot know that a feature must not use the database client, until a boundary says it.

Give the client a zone of its own, and leave that zone off the list of the features:

```yaml
zones:
  - name: client
    patterns: [src/data/client.ts]
    shared: true
  - name: data
    patterns: [src/data/**]
    shared: true
  - name: features
    patterns: [src/features/**]
boundaries:
  - from: features
    allow: [data]
  - from: data
    allow: [client]
```

A file that imports the client may no longer move into a feature, so the check leaves it where it is. A query that reaches the client through another file of the data layer is still reported. So is a file that never uses the client.

- **The client zone has to be shared.** Without the mark the check counts zones, and the data zone is the only one that ever uses the client.
- **A driver from npm has no zone.** A query that imports the driver directly is still reported. Put the driver behind a client file of your own.
- **Rules between packages do not count.** Neither does any other boundary [anchored on the imported module](/concepts/boundaries/#two-options-on-a-boundary).

If a feature may just as well talk to the database, move its queries into it instead. Each feature then holds all of its own code.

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

```yaml
zones:
  - name: spec
    patterns: ["**/*.test.*", "**/*.fixture.*"]
    role: tests
```

Please do not add a caller in production code so that the export has one. The finding goes away, and the codebase is worse than before.

An export is left alone when production loads its whole module, as a lazy import does. Nothing in that import says which export is taken.

## Tests that reach an internal

```yaml
testInternals: true
```

This reports a test that imports a symbol nobody outside the symbol's own directory calls.

```
no-test-reaches-an-internal                 1 error
    test/checkout.test.ts  reaches priceWithTax, an internal of src/checkout/tax.ts that only src/checkout/total.ts calls
```

priceWithTax exists because orderTotal in total.ts needed it. Fold it back in, and the checkout behaves the same while the test breaks. An agent that tidies the checkout later reads that red test as a mistake.

Drive the same cases through orderTotal, which is what production calls. When that is too expensive, let the symbol become a module with a caller of its own.

The check needs a zone with the tests role, and warns without one. It never reports a symbol in a zone with the wiring role, or a name that a zone with the api role passes on.

## One file answering to two audiences

```yaml
readerships: true
```

Some files are two files wearing one name. Every export has readers, and still no reader ever wants both halves. This check sorts a file's exports by who reads them, and reports the file when the groups never meet.

```
no-file-serves-two-readerships              1 error
    src/shared/format.ts  serves 2 readerships that never meet, and only renderBadge can leave without taking anything else with it:
        - parseAmount from src/billing
        - renderBadge from src/inbox
```

Split the file, so that each half lives with its own readers. Which half leaves depends on what you find:

- **The finding names one that can leave.** Move that one. The other goes through something private in the file, so it stays.
- **Every export goes through one private object**, such as a client, a connection or a context. This is the case you will meet most often, and it is a question about the object. If you would be content to name it and let other files import it, give it a file of its own, and make each audience a file that reads it. If not, the exports are one unit, and you can [accept the finding](/agents/baseline/).
- **A group has one member.** Ask first whether its caller can work the value out from what it already holds. Then the value belongs inside that caller, and no new file is needed.
- **The groups draw or decide the same thing**, such as one mark shown in a row and on a card. Make them one export that takes the difference as a value. Two unrelated things joined that way only hide the finding.

### How the groups are made

Two exports stay in one group when files in the same directory read both, or when one of them names the other. Sharing a private helper does not join them.

A reader in a zone with a role is left out, because the file that puts the app together uses both halves. A file in such a zone is never reported.

## Directory size

```yaml
maxFilesPerDirectory: 8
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

There is no default, because the right number depends on how you group files. A repository that gives each unit its own directory sits comfortably around 12. In a flat components folder with one file per component, 40 files are ordinary, so set 50 there.

Start with a limit high enough that the first run shows you a handful of real cases instead of a wall of them. Then lower it as you fix them.

The count takes the files directly in a directory, not those in its subdirectories. There is no exception list for the one directory that failed, because exceptions would quietly turn the check off.
