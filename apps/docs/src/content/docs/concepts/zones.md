---
title: Zones
description: A zone is a name you give to a group of files, and every other rule is written in those names.
claims:
  - every-file-belongs-to-a-zone
  - every-zone-has-a-file
  - every-zone-pattern-matches-a-file
---

A zone is a name you give to a group of files. You choose the files by their location, and you choose the name yourself.

Zones are worth taking your time over. Every other rule on this site is written in the names you invent here, so this is the one idea to get right.

You pick the files with path patterns. Each pattern is matched against a file's path relative to your project root, which is the directory holding the trueup.config.ts file. A pattern that starts with src therefore counts from there, not from wherever you happened to be standing when you ran the tool.

```ts
zones: [
  { name: "spec", patterns: ["**/*.test.ts"] },
  { name: "domain", patterns: ["src/domain/**"] },
  { name: "engine", patterns: ["src/engine/**"] },
  { name: "app", patterns: ["src/**"] },
]
```

The last pattern in that list is deliberately wide. It catches whatever the first three did not, and something has to.

## The first pattern that matches wins

A file belongs to the first zone whose pattern matches it, so the order you write them in is part of the rule. Put the narrow zones first and the catch-all last.

In the list above, the file src/domain/user.test.ts lands in spec rather than domain, because spec is written first.

## Leaving files out of a zone

Part of a folder may need rules of its own, such as old code you are replacing step by step. Give that part a zone, and put it above the zone that holds the rest:

```ts
zones: [
  { name: "old-domain", patterns: ["src/domain/old/**"] },
  { name: "domain", patterns: ["src/domain/**"] },
]
```

An exclamation mark in front of a pattern looks like a shorter way, since .gitignore uses it to make an exception. Here it turns the pattern around, so the pattern stands for every file outside that folder, and all of them would join the zone. The check refuses it beside other patterns, and the message says what to do:

```
the rulebook was found but could not be read, so nothing was checked
  /home/you/shop/trueup.config.ts lists `!src/domain/old/**` in the zone `domain`. The exclamation mark turns a pattern around, so it would put every other file into this zone. To leave files out, name them in a zone above this one.
  Until it loads, every rule it declares is off, and no run will say so.
```

As the only pattern of a zone it means what it says, so the check accepts it. In the rulebook of a workspace package the mark counts as part of the file name. The check then reports the pattern as one that matches no file.

## Every file must land somewhere

A file in no zone is an error. Nothing has classified it, so no rule can govern it.

Give your tests a zone of their own, and put it ahead of everything else. Tests left inside a source zone leak their fixture text into the other checks.

Three claims watch the zone names themselves. A claim is one sentence the tool believes about your project, which each run either proves or disproves. All three of these are errors when they fail:

| claim | what it believes |
|---|---|
| `every-file-belongs-to-a-zone` | every file matches a zone |
| `every-zone-has-a-file` | no zone is empty |
| `every-zone-pattern-matches-a-file` | no pattern is dead |

An empty zone or a dead pattern usually means a directory was renamed and a rule quietly stopped applying. Nothing else about the run looks any different when that happens, which is why it is worth catching early.

## Roles

A zone can also say what kind of thing it holds. You state that once, on the zone, and the other rules take it into account from then on, instead of you granting the same exception over and over.

```ts
zones: [
  { name: "spec", patterns: ["**/*.test.ts", "**/*.fixture.ts"], role: "tests" },
  { name: "root", patterns: ["src/main.ts"], role: "wiring" },
  { name: "api", patterns: ["src/index.ts"], role: "api" },
]
```

The wiring role marks the file that assembles everything and is imported by nothing. In a front end that is usually src/main.tsx. On a server it is the entry that mounts your routers. A file like that has no internals of its own, so [the internals check](/checks/placement/#tests-that-reach-an-internal) never reports one.

The tests role marks a test suite. With colocation switched on, it also enables the check for [exports that exist only for a test](/checks/placement/#exports-that-exist-only-for-a-test). And when you turn testInternals on, this role is how the tool knows which imports belong to a test.

The api role marks a package's public surface. Names re-exported there answer to consumers outside the code being analysed, and in a monorepo it is the only zone another member may enter. A member is one package inside a workspace that keeps its own rules. Those names also count as surface for the internals check, wherever they are declared.

None of the three roles counts as the lone consumer of a name in the [colocation check](/checks/placement/). Without that exclusion, tests alone accounted for 646 of 758 findings on a large monorepo.

## Zones written to serve one layer

A zone can also say that it exists for the layer above it. That is the usual shape when a project splits by kind, and every component is there for a route to use.

```ts
{ name: "components", patterns: ["src/components/**"], shared: true },
```

Being used by one zone is then no longer evidence that the code sits in the wrong place, and the colocation check counts [parts of that consumer](/checks/placement/#a-layer-that-serves-one-layer) instead.

## Asking where a file belongs

When you are unsure which zone something falls into, ask.

```sh
npx trueup explain src/engine/newThing.ts
```

```
<answer>
<paths>
* src/engine/newThing.ts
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
```

The answer is tagged so a coding assistant reads each part without guessing where it ends. Where zone names share a prefix, the zones it may reach are nested under that prefix.

Useful when you are deciding where something goes. It is useful to an agent too, a coding assistant that writes code in your project, if you tell it to run this before it creates a file. A path in no zone is reported as such, which is the answer you want before you make a directory nothing covers.

The vocabulary only appears when a [seam rule](/checks/seams/) covers the file. A seam is the line between reusable code and code that knows your business. Without such a rule, the zone and its reach are the whole answer.

Name every file you are about to write in one call. Files that get the same answer share one block, so a directory of new files costs about as much to ask about as one file:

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

<also-runs>
* a-named-custom-rule
</also-runs>
```

The last block names the [custom rules](/checks/custom-rules/) that can reach these paths, once for all of them. A rule in the root config runs over every file. A rule a workspace member defines sees only that member, so it is named only when one of the paths falls inside it.

Add a name to the path and the question changes. Instead of where this file may reach, you are asking who reads this one thing, and what it would cost to move it somewhere else:

```sh
npx trueup explain src/engine/table.ts#rowKey
```

The answer names the files and directories that read it, and the zones those readers sit in with any role they carry. Then it prices the move:

- whether enough readers are far enough away for a move to have somewhere to land
- how many declarations would have to travel with it
- which of the ones staying behind would need to import it back

That last number is the honest price of the move.

The roles are worth reading closely there. A reader in a zone with a role is a real reader, and it is still not what the colocation check counts. A name with three reader zones can honestly be reported as having one consumer.

Sometimes the zone that declares a name also keeps a reader of it, and may not reach the zone the other readers sit in. The answer says so, instead of saying a move has somewhere to go. Moving the name would leave that reader reaching across a boundary, so the move is not the free one the other numbers would suggest.

## Asking where a new file may live

The question above starts from a path. Often you have the opposite: you know what the new file has to import, and the path is the part you are trying to work out.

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

The first list names the files it must import. The second names the files that will import it. Both take several paths, separated by commas.

The answer is every zone allowed to reach all of the first and reachable from all of the second, with a directory where that zone's files already sit. Leave the second list off and the answer widens, because nothing yet says which zones will reach into the new file.

Sometimes no zone qualifies. That answer is the useful one, because it separates two situations that look the same while you are stuck.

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

That is a gap in the rules. Nothing yet describes a part of the project allowed to see both of those, and writing one down is ordinary work.

The other situation is not.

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

No zone can help here, because any zone that could hold the file would complete a loop. The file is doing two jobs, and you know that before writing a line of it.
