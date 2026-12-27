---
title: Zones
description: A zone is a name you give to a group of files, and every other rule is written in those names.
claims:
  - every-file-belongs-to-a-zone#every-file-must-land-somewhere
  - every-zone-has-a-file#every-file-must-land-somewhere
  - every-zone-pattern-matches-a-file#every-file-must-land-somewhere
---

A zone is a name you give to a group of files. You choose the files by where they sit, and you choose the name yourself. Every other rule on this site is written in those names.

You pick the files with path patterns. A pattern counts from your project root, which is the folder that holds trueup.config.ts, wherever you run the tool from.

```ts
zones: [
  { name: "spec", patterns: ["**/*.test.ts"] },
  { name: "domain", patterns: ["src/domain/**"] },
  { name: "engine", patterns: ["src/engine/**"] },
  { name: "app", patterns: ["src/**"] },
]
```

The last pattern in that list is deliberately wide. It catches whatever the first three did not.

## The first pattern that matches wins

A file belongs to the first zone whose pattern matches it, so the order you write them in is part of the rule. Put the narrow zones first and the catch-all last.

In that list, the file src/domain/user.test.ts lands in spec rather than domain, because spec is written first. Give your tests a zone of their own like this one, ahead of everything else. Tests left inside a source zone leak their fixture text into the other checks.

## Every file must land somewhere

A file in no zone is an error, because no rule can govern it. Three [claims](/checks/) watch the zones themselves, and each one is an error when it fails:

| claim | what it believes | what to do when it fails |
|---|---|---|
| `every-file-belongs-to-a-zone` | every file matches a zone | Move the file under a zone, or declare a zone that covers it. |
| `every-zone-has-a-file` | no zone is empty | Correct the zone's patterns, or remove the zone. |
| `every-zone-pattern-matches-a-file` | no pattern is dead | See whether a zone written before it takes the files. If not, correct the pattern or delete it. |

An empty zone or a dead pattern usually means a directory was renamed and a rule quietly stopped applying. Nothing else in the run shows it.

### Planning zones before their code

In a new project you may want to settle the zones first and write their code later. A zone without a file is then reported twice, once for the zone and once for its pattern. Accept both into the [baseline](/agents/baseline/):

```sh
npx trueup --update-baseline
```

```
accepted 2 findings into trueup.baseline.json · the first baseline

every-zone-has-a-file                       1 new
every-zone-pattern-matches-a-file           1 new
```

The build passes from then on, and the planned zone stays visible as a warning. Your boundaries hold from its first file on.

You cannot forget the entries, because that first file makes them stale. The next run ends with exit code 2 and names them:

```
every-baseline-entry-is-still-needed        2 warnings
    every-zone-has-a-file no longer reports this: zone web matches no file
    every-zone-pattern-matches-a-file no longer reports this: zone web pattern src/web/** matches no file
```

Run the same command again to drop them.

## Asking where a file belongs

When you are unsure which zone a file falls into, ask. The file does not have to exist yet.

```sh
npx trueup explain src/engine/table.ts
```

```
<answer>
<paths>
* src/engine/table.ts
</paths>
<zone>engine</zone>
<may-reach>
* engine
* shared
</may-reach>
</answer>
```

The answer names the zone, and then every zone this file may import from. Your [boundaries](/concepts/boundaries/) decide that second part, and here one of them lets the engine reach shared. A path that no zone covers is reported as such.

### Several files in one call

Name every file you are about to write in one call. Files that get the same answer share one block:

```sh
npx trueup explain src/engine/newThing.ts src/engine/otherThing.ts src/shared/format.ts
```

```
<answer>
<paths>
* src/engine/newThing.ts
* src/engine/otherThing.ts
</paths>
<zone>engine</zone>
<may-reach>
* engine
* shared
</may-reach>
<may-not-name owner="domain">
* Warrant
* WarrantKind
* warrantKinds
</may-not-name>
<may-not-repeat owner="domain">
* search
* testimony
</may-not-repeat>
</answer>

<answer>
<paths>
* src/shared/format.ts
</paths>
<zone>shared</zone>
<may-reach>
* engine
* domain
* shared
</may-reach>
</answer>

<custom-rules>
* a-named-custom-rule
</custom-rules>
```

- **The two lists of words** appear only when a [seam rule](/checks/seams/) covers the file. They hold what the file may not name and may not repeat.
- **The last block** names the [custom rules](/checks/custom-rules/) that can reach these paths, once for all of them. A rule that a workspace package defines is named only when one of the paths falls inside that package.
- **Zones that share a prefix** are nested under it, as the zones of one workspace package do.

### Asking what moving one name would cost

Add a name to the path, and the answer says who reads that one thing and what it would cost to move it somewhere else.

```sh
npx trueup explain src/engine/table.ts#rowKey
```

```
<answer>
<paths>
* src/engine/table.ts#rowKey
</paths>
<read-by>
* src/domain/order.ts
* src/engine/table.test.ts
* src/screens/orders.ts
</read-by>
<reader-zones>
* app
* domain
* spec (tests)
a role changes what a claim expects of a zone: trueup docs zones
</reader-zones>
<reader-directories>
* src/domain
* src/engine
* src/screens
2 directories beyond its own read it, so a split has somewhere to land
</reader-directories>
<cut-cost>travels 0, promote 0, follows 1, import back 1</cut-cost>
<travels>none</travels>
<promote>
none
nothing else in this file reads what it reaches, so no one else has to agree
</promote>
<follows>
* ../shared/text.ts
more than one zone reads this, so where it would land is not settled
</follows>
<import-back>
* tableOf
these stay in this file and read it, so the cut is not free until they import it back
</import-back>
<claims>
none
delegated tools are not consulted here; run the check itself for those
</claims>
</answer>
```

The cut cost is the price of the move, in four numbers:

- **Travels** counts the declarations that only this name uses, so they move along with it.
- **Promote** counts the private declarations that the rest of the file uses as well. They have to be exported first.
- **Follows** counts the imports that the moved code takes along.
- **Import back** counts the declarations that stay behind and use the name. Look at this one first, because each of them ties the old file to the new one.

A reader in a zone with a [role](#roles) is a real reader, and the [colocation check](/checks/placement/) still does not count it. So a name with three reader zones can be reported there as having one consumer.

Sometimes the declaring zone keeps a reader of its own and may not reach the zone of the other readers. The answer then says so, because a move would leave that reader reaching across a boundary.

### Asking where a new file may live

Sometimes you know what a new file has to import, and its path is the part you are trying to work out.

```sh
npx trueup explain --needs=src/domain/thing.ts --read-by=src/ui/screen.ts
```

```
<new-file>
<reaches>
* domain
</reaches>
<read-by>
* ui
</read-by>
<may-live>
* api, at src/api
</may-live>
</new-file>
```

The first flag names the files it must import. The second names the files that will import it, and you may leave it off. Both take several paths, separated by commas.

The answer is every zone that may reach all of the first and be reached from all of the second. Beside each zone stands a directory where its files already sit. When that directory is [full](/checks/placement/#directory-size), the answer names a subdirectory of it, or asks you to make room first.

Your boundaries may allow a zone where the [colocation check](/checks/placement/#colocation-code-with-only-one-customer) would report the file afterwards. If you use that check, the answer keeps such a zone apart, with the words of the finding:

```sh
npx trueup explain --needs=src/api/client.ts --read-by=src/ui/screen.ts
```

```
<new-file>
<reaches>
* api
</reaches>
<read-by>
* ui
</read-by>
<may-live>
* ui, at src/ui
</may-live>
<reported-by-colocation>
* api: declares it, used only by src/ui/screen.ts, so the file is in the wrong directory rather than the declaration
</reported-by-colocation>
</new-file>
```

That check counts the readers, so name every file that will import the new one. A file with [two audiences](/checks/placement/#one-file-answering-to-two-audiences) shows up only once it is written, because the answer cannot know which reader will take which name.

When no zone qualifies, the answer says why, and what to do instead. One reason is a gap in the rules:

```sh
npx trueup explain --needs=src/api/client.ts,src/store/db.ts
```

```
<new-file>
<reaches>
* api
* store
</reaches>
<read-by>none</read-by>
<may-live>
nowhere
no zone may reach api and store at once, and a zone that may would close no cycle
declare one, named for what it holds rather than for being shared
</may-live>
</new-file>
```

Another is a file that does two jobs. Any zone that could hold it would complete a loop:

```sh
npx trueup explain --needs=src/ui/screen.ts --read-by=src/domain/thing.ts
```

```
<new-file>
<reaches>
* ui
</reaches>
<read-by>
* domain
</read-by>
<may-live>
nowhere
a zone reaching ui and read by domain would close a cycle, because ui already reaches domain
this is two files rather than one: split it along the zones it reaches
</may-live>
</new-file>
```

A loop also closes when one zone stands on both sides, so the file imports from it and serves it. The answer names that zone. When another zone reads the file too, it asks you to split along the readers, so each of them keeps its own part.

The colocation check can be the reason as well, when it would report the file in every zone your boundaries allow. The answer then says whether a new zone helps, or what to change about the readers first.

## When a zone needs more

### Leaving files out of a zone

Part of a folder may need rules of its own, such as old code you are replacing step by step. Give that part a zone, and write it before the zone that holds the rest:

```ts
zones: [
  { name: "old-domain", patterns: ["src/domain/old/**"] },
  { name: "domain", patterns: ["src/domain/**"] },
]
```

An exclamation mark in front of a pattern looks like a shorter way, since .gitignore uses it to make an exception. Here it turns the pattern around, so the pattern stands for every file outside that folder. The check refuses it beside other patterns:

```
the rulebook was found but could not be read, so nothing was checked
  /home/you/shop/trueup.config.ts lists `!src/domain/old/**` in the zone `domain`. The exclamation mark turns a pattern around, so it would put every other file into this zone. To leave files out, name them in a zone above this one.
  Until it loads, every rule it declares is off, and no run will say so.
```

As the only pattern of a zone it means what it says, so the check accepts it. In the rulebook of a workspace package the mark counts as part of the file name, and the check reports the pattern as one that matches no file.

### Roles

A role says what kind of thing a zone holds. You state it once, on the zone, and the checks take it into account from then on.

```ts
zones: [
  { name: "spec", patterns: ["**/*.test.ts", "**/*.fixture.ts"], role: "tests" },
  { name: "root", patterns: ["src/main.ts"], role: "wiring" },
  { name: "api", patterns: ["src/index.ts"], role: "api" },
]
```

- **The wiring role** marks the file that assembles everything and is imported by nothing. In a front end that is usually src/main.tsx, and on a server it is the entry that mounts your routers. [The internals check](/checks/placement/#tests-that-reach-an-internal) never reports a name declared there.
- **The tests role** marks a test suite. The internals check needs it to know which imports belong to a test, and so does the check for [exports that exist only for a test](/checks/placement/#exports-that-exist-only-for-a-test).
- **The api role** marks a package's public surface. In a [monorepo](/concepts/monorepos/) it is the only zone another package may enter. Names re-exported there also count as surface for the internals check, wherever they are declared.

A zone with any of the three never counts as the only consumer of a name in the [colocation check](/checks/placement/).
