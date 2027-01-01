---
title: Zones
description: A zone is a name you give to a group of files, and every other rule is written in those names.
claims:
  - every-file-belongs-to-a-zone#every-file-must-land-somewhere
  - every-zone-has-a-file#every-file-must-land-somewhere
  - every-zone-pattern-matches-a-file#every-file-must-land-somewhere
---

A zone is a name you give to a group of files. You choose the files by where they sit, and you choose the name yourself. Every other rule on this site is written in those names.

You pick the files with path patterns. A pattern counts from your project root, which is the folder that holds your [config](/reference/config/), wherever you run the tool from.

```yaml
zones:
  - name: spec
    patterns: ["**/*.test.ts"]
  - name: domain
    patterns: [src/domain/**]
  - name: engine
    patterns: [src/engine/**]
  - name: app
    patterns: [src/**]
```

The last pattern in that list is deliberately wide. It catches whatever the first three did not.

Each zone needs a name of its own, and a config that repeats one is refused. To give one zone two places, write both patterns in its list.

## The first pattern that matches wins

A file belongs to the first zone whose pattern matches it, so the order you write them in is part of the rule. Put the narrow zones first and the catch-all last.

In that list, the file src/domain/user.test.ts lands in spec rather than domain, because spec is written first. Give your tests a zone of their own like this one, ahead of everything else.

## Every file must land somewhere

A file in no zone is an error, because no rule can govern it. Three [claims](/checks/) watch the zones themselves, and each one is an error when it fails:

| claim | what it believes | what to do when it fails |
|---|---|---|
| `every-file-belongs-to-a-zone` | every file matches a zone | Move the file under a zone, or declare a zone that covers it. A folder that is not part of your project can be [left out](#folders-that-are-not-part-of-your-project). |
| `every-zone-has-a-file` | no zone is empty | Correct the zone's patterns, or remove the zone. |
| `every-zone-pattern-matches-a-file` | no pattern is dead | See whether a zone written before it takes the files. If not, correct the pattern or delete it. |

An empty zone or a dead pattern usually means a directory was renamed and a rule quietly stopped applying. Nothing else in the run shows it.

### Folders that are not part of your project

The run also reads folders that git ignores, such as a folder of private notes with old scripts in it. Name such a folder in the rulebook at the root, and the run passes over it:

```yaml
ignoreDirectories:
  - .git
  - node_modules
  - dist
  - build
  - out
  - coverage
  - .next
  - .turbo
  - .trueup-cache
  - notes
```

- **Keep the other entries.** Your list replaces the default one, which leaves out node_modules and the usual build folders. In a trueup.config.ts, spread `IGNORED_DIRECTORIES` from the package into the list instead.
- **Compare the two lists when you update.** A later version of trueup may add a folder to its defaults, and your copy does not get it.
- **Pick a name no other folder has.** The name counts at any depth, so a folder src/notes would lose its rules too, and no line of the report would say so.

### Planning zones before their code

In a new project you may want to settle the zones first and write their code later. A zone without a file fails the check, so accept it into the [baseline](/agents/baseline/):

```sh
npx trueup --update-baseline
```

The build passes from then on, and your boundaries hold from the first file of the zone on. Once that file exists, the baseline still calls the zone empty. The next run ends with exit code 2 and names the command that removes the old entry:

```sh
npx trueup --prune-baseline
```

That command [accepts nothing](/agents/baseline/#when-you-fix-one), so an agent can run it while it fills the zones you planned. The rules themselves stay as you wrote them. Give each planned zone [a description](#saying-what-a-zone-is-for), so the agent knows what you meant it for.

## Saying what a zone is for

A name such as domain can mean something else to everyone who reads it. Add a description, and say in a sentence or two what belongs in the zone and what does not:

```yaml
zones:
  - name: domain
    description: The rules of the shop, such as prices and discounts. No network and no screen.
    patterns: [src/domain/**]
  - name: screens
    description: What a customer sees. It asks the domain for every number.
    patterns: [src/screens/**]
```

An agent reads it at the start of a session when you [hand it the whole shape](/agents/instructions/#handing-an-agent-the-whole-shape). It reads it again when it asks where a file belongs:

```sh
npx trueup explain src/domain/discount.ts
```

```
<answer>
<paths>
* src/domain/discount.ts
</paths>
<zone>domain</zone>
<zone-description>The rules of the shop, such as prices and discounts. No network and no screen.</zone-description>
<may-reach>
* domain
</may-reach>
</answer>
```

- **It helps most in a zone you planned.** While the zone has no file, its description is all an agent can learn about it.
- **No check judges it.** A description that forbids the network stops nobody. Write a [boundary](/concepts/boundaries/) for what must hold.
- **Put it in quotes when it holds a colon.** YAML would read the words before the colon as a key.

## Roles

A role says what kind of thing a zone holds. You state it once, on the zone, and the checks take it into account from then on.

```yaml
zones:
  - name: spec
    patterns: ["**/*.test.ts", "**/*.fixture.ts"]
    role: tests
  - name: root
    patterns: [src/main.ts]
    role: wiring
  - name: api
    patterns: [src/index.ts]
    role: api
```

- **The wiring role** marks the file that assembles everything and is imported by nothing. In a front end that is usually src/main.tsx, and on a server it is the entry that mounts your routers.
- **The tests role** marks a test suite. The checks on [exports for tests](/checks/placement/#exports-that-exist-only-for-a-test) and on [internals](/checks/placement/#tests-that-reach-an-internal) need it to know which imports belong to a test.
- **The api role** marks a package's public surface. In a [monorepo](/concepts/monorepos/) it is the only zone another package may enter.

The [colocation check](/checks/placement/) does not count a zone with any of the three as a reader, also when another zone reads the same name.

## Asking where a file belongs

When you are unsure which zone a file falls into, ask. The file does not have to exist yet, and one call takes several paths.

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

The answer names the zone, and then every zone this file may import from. Your [boundaries](/concepts/boundaries/) decide that second part, and here one of them lets the engine reach shared. When a [seam rule](/checks/seams/) or a [custom rule](/checks/custom-rules/) covers the file, the answer says that too.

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

The first flag names the files it must import. The second names the files that will import it, and you may leave it off. Both take several paths, separated by commas. Name every reader, because the [colocation check](/checks/placement/#colocation-code-with-only-one-customer) counts them.

Each folder in the answer has passed the same checks as a place you name yourself, which the next section shows. A zone that your boundaries allow and another check refuses is listed under `reported`, with the check and its reason.

When no zone can hold the file, the answer says why and what to do instead. Usually a zone is missing, or the file does two jobs and has to be split.

### Checking a place you have in mind

You may have picked a path already. Name it before the flags, and the answer says what trueup would report there once the file is written.

```sh
npx trueup explain src/shared/price.ts --read-by=src/cart/page.ts
```

```
<answer>
<paths>
* src/shared/price.ts
</paths>
<zone>shared</zone>
<may-reach>
* shared
</may-reach>
<claims>
* no-value-is-declared-away-from-its-only-consumer  src/shared/price.ts  declares it, used only by src/cart/page.ts, so the file is in the wrong directory rather than the declaration
only claims about its imports and its place are asked here; the rest judge the file once it is written
</claims>
</answer>
```

Only the cart reads this file, so it belongs in the cart and not in shared. The word "it" stands for whatever the file will export. When nothing stands against the place, the claims block says none.

- **A file you name need not exist yet.** It counts for the zone its path falls into. That goes for both questions.
- **A path that exists already is asked about one more export.** What trueup reports about the file as it is stays out of the answer.
- **The full check still has the last word.** Some checks need the finished code, such as the one for [a file that serves two audiences](/checks/placement/#one-file-answering-to-two-audiences).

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
…
<cut-cost>travels 0, promote 0, follows 1, import back 1</cut-cost>
…
</answer>
```

The cut cost is the price of the move, in four numbers:

- **Travels** counts the declarations that only this name uses, so they move along with it.
- **Promote** counts the private declarations that the rest of the file uses as well. They have to be exported first.
- **Follows** counts the imports that the moved code takes along.
- **Import back** counts the declarations that stay behind and use the name. Look at this one first, because each of them ties the old file to the new one.

## Leaving files out of a zone

Part of a folder may need rules of its own, such as old code you are replacing step by step. Give that part a zone, and write it before the zone that holds the rest:

```yaml
zones:
  - name: old-domain
    patterns: [src/domain/old/**]
  - name: domain
    patterns: [src/domain/**]
```

An exclamation mark in front of a pattern does not do this, although .gitignore uses it that way. In a zone it turns the pattern around, so the pattern stands for every file outside that folder.

To leave files out by their name, put the mark in front of round brackets, and list the endings inside. Write the pattern in quotes, because YAML gives the star and the mark a meaning of their own:

```yaml
zones:
  - name: pages
    patterns: ["src/pages/**/!(*.test|*.fixture).ts"]
```

A file left out this way still needs a zone of its own. Without one, the check names it:

```
every-file-belongs-to-a-zone                2 errors
    src/pages/cart.test.ts  matches no zone
    src/pages/orders/list.fixture.ts  matches no zone
```
