---
title: The same thing written twice
description: The one check here that looks for an import which should exist and does not.
claims:
  - no-declaration-is-written-twice
---

This check finds a declaration that is written in more than one file, where all but one should import it.

An agent that cannot find the helper you already have writes a new one. Each copy is correct, a few lines long, and passes review. Meanwhile the codebase grows a second answer to a question it had already answered.

Three other kinds of tool miss this. Every copy is used, so a dead-code checker passes. The copies sit in different files, so a linter passes. And they are far too small for a copy-paste detector to report without burying you.

Turn it on with the length of the shortest declaration worth reporting, in characters:

```yaml
duplication: 60
```

## What it compares

It compares whole declarations and leaves out their names and their line breaks. Other quote marks, a missing semicolon or a comment make it a different text. A copy that was renamed on the way is still a copy, and renaming is what happens when the second one is written from memory rather than pasted.

```
no-declaration-is-written-twice             3 errors
    src/app/assign.ts:3:14  declares toPosix, which is written the same way in src/store/protected.ts, src/web/isolation.ts, and a shared copy may live in paths or store
    src/store/protected.ts:3:14  declares posix, which is written the same way in src/app/assign.ts, src/web/isolation.ts, and a shared copy may live in paths or store
    src/web/isolation.ts:3:14  declares posix, which is written the same way in src/app/assign.ts, src/store/protected.ts, and a shared copy may live in paths or store
```

### This is not a copy-paste detector

A copy-paste detector slides a window over a stream of tokens, so it needs a long match before it can be confident. We tried one on a project with a single renamed copy of three lines. At its defaults it missed the copy. Set low enough to find it, it reported most of trueup's own repository as well.

So keep each tool at its own threshold, and run both. [The detector from fallow](/integrations/linters/#copy-paste-from-fallow) finds near-miss copies this rule cannot see.

## Picking the number

Start around 60 and read what comes back. A lower number finds more real duplication and more shared test scaffolding. A higher one finds only the large copies. There is no default, because the right number depends on how much of your test setup you want to share.

Two kinds of finding are not bugs:

- **A path constant repeated across test files.** It is the same declaration, and you may decide that is fine.
- **Two types with the same shape and different meanings.** They stay apart. Renaming one does not close the finding, because the name is not compared.

Record what you accept in the [baseline](/agents/baseline/).

## Fixing one

Keep one copy where every caller may reach it, and delete the rest:

1. Write the declaration in the shared module and export it.
2. In each file that held a copy, replace the declaration with an import of that module.

When the copies sit in more than one [zone](/concepts/zones/), the finding names the zones that may hold the one you keep. It leaves out a zone where the shared copy would break the rule for [sibling directories](/checks/isolation/) or close [a cycle between zones](/concepts/boundaries/#zones-that-depend-on-each-other).

When it names none, declare a zone every copy may reach. Name it for what it holds, and let it reach nothing itself. A general util zone soon collects everything.

If the finding says that the rule for sibling directories stands in the way, put the new zone outside that group. It may also stand inside, in a directory that the group [shares through its except list](/checks/isolation/#declaring-a-group).

A test that works out its expected value the way the code does is the exception. With an import it would compare the code with itself, and pass whatever the code returns. Write the finished value out in the test instead, and delete the copy:

```ts
expect(digestOf("a")).toBe("ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb");
```

A copy that only prepares the test may be imported like any other. A value written out whole in a test is compared only with other tests, so a copy of it in the code is not reported.

:::caution
Please do not write the shared copy in a different shape so that the rule stops matching it. The second answer is still there, and nothing reports it any more.
:::

### When the copies sit in two packages

The shared copy usually needs a third package. Create it, and name it in the rulebooks of both:

```yaml
allow: [money]
```

The next run then names the zone that package offers to others:

```
packages/web/src/cart.ts:1:14  declares priceOf, which is written the same way in packages/api/src/receipt.ts, and a shared copy may live in money/door
```

### When you use the colocation check

The [colocation check](/checks/placement/#colocation-code-with-only-one-customer) sends code to its only reader. So the finding leaves out every zone where that check would report the shared copy, and says what is left:

- **The copy needs a zone of its own.** There it has two readers and stays unreported.
- **The copy needs a zone with the tests role.** Only tests use it. Put it in such a zone that every one of those tests may reach.
- **No zone may hold the copy, because colocation reports it anywhere else.** Only one reader counts, since the other sits in a zone with a [role](/concepts/zones/#roles). Move the code that uses the copy out of that zone, into one without a role. A new zone closes nothing here.

### The order when the guard is installed

[The write-time guard](/agents/guard/) checks each edit before it is saved, so with it the order of the steps matters.

**Into a new file**, write the shared module first and replace the copies afterwards. The guard lets that write through, because a move looks exactly like a copy until the old one is gone.

**Into a file that already exists**, there is no such allowance. The guard refuses an edit that leaves a copy in it while another one stands, so the order turns around:

1. Delete the declaration from every file that held a copy, leaving any use of it in place.
2. Add the declaration to the file you chose.
3. Import it wherever a copy was used.

If you would rather add the new copy first and delete the old one last, let this check [wait for the full check](/agents/guard/#claims-that-can-wait-for-the-full-check).
