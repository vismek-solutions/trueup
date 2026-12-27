---
title: The same thing written twice
description: The one check here that looks for an import which should exist and does not.
claims:
  - no-declaration-is-written-twice
---

This check finds a declaration that is written in more than one file, where all but one should import it.

An agent that cannot find the helper you already have writes a new one. Each copy is correct, a few lines long, and passes review. Meanwhile the codebase grows a second answer to a question it had already answered.

Three other kinds of tool miss this. Every copy is used, so a dead-code checker passes. The copies sit in different files, so a linter passes. And they are far too small for a copy-paste detector to report without burying you.

Turn it on with the length of the shortest declaration worth reporting:

```ts
duplication: 60
```

Run a copy-paste detector beside it. [The one from fallow](/integrations/linters/#copy-paste-from-fallow) finds near-miss copies this rule cannot see.

## What it compares

It compares whole declarations and leaves out their names. A copy that was renamed on the way is still a copy, and renaming is what happens when the second one is written from memory rather than pasted.

```
no-declaration-is-written-twice             3 errors
    src/app/assign.ts:3:14  declares toPosix, which is written the same way in src/store/protected.ts, src/web/isolation.ts, and a shared copy may live in paths or store
    src/store/protected.ts:3:14  declares posix, which is written the same way in src/app/assign.ts, src/web/isolation.ts, and a shared copy may live in paths or store
    src/web/isolation.ts:3:14  declares posix, which is written the same way in src/app/assign.ts, src/store/protected.ts, and a shared copy may live in paths or store
```

### How the length is counted

The number counts characters, with every run of whitespace taken as one space. Spaces just inside brackets and a trailing comma are dropped, because a formatter adds both when it wraps a list. So a copy matches whether or not it was wrapped, and its length is the same either way.

### This is not a copy-paste detector

A copy-paste detector slides a window over a stream of tokens. It needs a long match before it can be confident, while this rule compares whole declarations and can work with a threshold of 60 characters.

These rows were measured with fallow, on a project holding one genuine three-line renamed copy and on trueup's own repository:

| | the renamed copy | trueup's repository |
|---|---|---|
| fallow at its defaults | missed | 0 |
| fallow at 3 lines, 40 tokens | missed | 0 |
| fallow at 1 line, 5 tokens, identifiers blinded | found, plus an invented group on three files | 886 groups, 90% of the codebase |

This rule found exactly the renamed copy. So keep each tool at its own threshold, rather than lowering the detector until it finds what this rule finds.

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

A test that works out its expected value the way the code does is the exception. With an import it would compare the code with itself, and pass whatever the code returns. Write the finished value out in the test instead, and delete the copy:

```ts
expect(digestOf("a")).toBe("ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb");
```

A long value may stand in a constant at the top of the test, also when the code holds the same one. This goes for a text, a number, a list or an object that is written out whole, with no call and no other name in it. The check compares such a value in a test only with the ones in other tests, so two tests that hold it are still reported.

A copy that only prepares the test may be imported like any other. The report prints this advice when one copy is in a zone with the `tests` role and another is not.

When the copies sit in more than one [zone](/concepts/zones/), the finding names the zones that may hold the one you keep. When it names none, declare a zone every copy may reach. Name it for what it holds, and let it reach nothing itself. A general util zone soon collects everything.

:::caution
Please do not write the shared copy in a different shape so that the rule stops matching it. The second answer is still there, and nothing reports it any more.
:::

### Where a shared copy may live

A zone qualifies when every copy may reach it and it may reach whatever the declaration itself imports. A zone that holds a copy can still be the answer, so long as every other copy may reach it. Copies inside a single zone get no list, because that zone is the answer already.

Sometimes nothing qualifies.

```
no-declaration-is-written-twice  2 errors
    src/app/one.ts:1:14  declares total, which is written the same way in src/web/two.ts, and no zone may hold a copy all of them could reach
    src/web/two.ts:1:14  declares total, which is written the same way in src/app/one.ts, and no zone may hold a copy all of them could reach
```

That is a missing zone rather than a dead end. Declare one that every copy may reach, and the next run names it.

When the copies sit in two packages, the shared one usually needs a third package. Create it, and name it in the rulebooks of both:

```ts
allow: ["money"]
```

The next run then names the zone that package offers to others:

```
packages/web/src/cart.ts:1:14  declares priceOf, which is written the same way in packages/api/src/receipt.ts, and a shared copy may live in money/door
```

### When you use the colocation check

The [colocation check](/checks/placement/#colocation-code-with-only-one-customer) sends code to its only reader. In some zones your boundaries allow, it would report the shared copy and send it on. The finding leaves those zones out:

```
no-declaration-is-written-twice                   2 errors
    src/api/cart.ts:1:7  declares price, which is written the same way in src/ui/screen.ts, and a shared copy needs a zone of its own, because colocation would report it in api
    src/ui/screen.ts:3:7  declares price, which is written the same way in src/api/cart.ts, and a shared copy needs a zone of its own, because colocation would report it in api
```

The ui zone may reach api, so the boundaries would let the copy sit there. But ui would then be its only reader from outside. In a zone of its own, the copy has two readers and stays.

A zone with a [role](/concepts/zones/#roles) never counts as a reader. That leads to two more answers:

- **The copy needs a zone with the tests role.** Only tests use it. Put it in such a zone that every one of those tests may reach.
- **No zone may hold the copy.** Only one reader counts, and your boundaries keep the copy out of that reader's zone. A new zone closes nothing here. Move the code that uses the copy out of the zone with the role, into one without. Then two zones read the copy, and the next run says where it goes.

### The order when the guard is installed

[The write-time guard](/agents/guard/) checks each edit before it is saved, so with it the order of the steps matters. Without it, only the end state is judged.

**Into a new file**, write the shared module first and replace the copies afterwards. A file that does not exist yet may hold a declaration that still stands elsewhere, because a move looks exactly like a copy until the old one is gone. The guard lets that write through and tells the agent what comes next:

```
This new file goes through, but it holds a copy of something that stands in another file.

  declares priceOf, which is written the same way in src/cart.ts

Do this next:
- If you are moving it, delete the other copy now. Until then, an edit that leaves the copy in this file is refused.
- If you are not, keep one copy and import it.
- If a test works out an expected value with it, write that value out in the test instead. Importing it would compare the code with itself.
```

**Into a file that already exists**, there is no such allowance. The guard refuses an edit that leaves a copy in it while another one stands, so the order turns around:

1. Delete the declaration from every file that held a copy, leaving any use of it in place.
2. Add the declaration to the file you chose.
3. Import it wherever a copy was used.

The full check keeps failing through the middle of that, and stops once the last copy is gone.

If you would rather add the new copy first and delete the old one last, let this check [wait for the full check](/agents/guard/#claims-that-can-wait-for-the-full-check).
