---
title: Starting on the code you already have
description: Write down what is already there, then hold the line from today.
claims:
  - every-baseline-entry-is-still-needed
---

A first run on a codebase with some history behind it finds plenty. You do not have to fix it before you go on. Write down what is already there:

```sh
npx trueup --update-baseline
```

That writes trueup.baseline.json next to your config. The file is your baseline, the recorded list of problems you have agreed to live with for now.

- **Commit it.** The record is shared by the team. With one copy per developer, everyone's build would fail differently.
- **A new violation fails the build** from then on.
- **A recorded one prints as a warning.** It stays visible, so nobody forgets that it is there.

## When you fix one

If you fix a violation that is in the baseline, the next run ends with exit code 2 and tells you to update the file. Nothing has gone wrong. The list has grown shorter, and the record needs to catch up.

Fix any new finding first, because the update accepts everything it finds. Then run the same command again. It says what it dropped:

```
accepted 0 findings into trueup.baseline.json · 1 retired

every-import-respects-its-zone-boundary     1 retired
```

The run fails here on purpose. Otherwise a baseline slowly turns into a list of permanent exemptions nobody dares delete.

### What the run says it accepted

The first run has nothing to compare against, so it counts what it took, one line per claim:

```
accepted 1 finding into trueup.baseline.json · the first baseline

every-import-respects-its-zone-boundary     1 new
```

Every run after that names each entry it added:

```
accepted 2 findings into trueup.baseline.json · 1 new

every-import-respects-its-zone-boundary     1 new
    src/engine/report.ts  is engine and may not reach domain: thing from src/domain/thing.ts
```

A baseline that grows is a decision to live with something new, and this list lets whoever reads the commit see what it was. When the run accepts only what the file already held, it says so in one line:

```
accepted 2 findings into trueup.baseline.json · nothing changed
```

### What an entry remembers

An entry is keyed on three things: the [claim](/start/reports/), the file and the message.

```json
{
  "entries": [
    {
      "claim": "every-file-belongs-to-a-zone",
      "file": "scripts/build.ts",
      "message": "matches no zone"
    },
    {
      "claim": "every-import-respects-its-zone-boundary",
      "file": "src/hooks/useCart.ts",
      "message": "is hooks and may not reach components: CartRow from src/components/CartRow.tsx"
    }
  ]
}
```

- **A line number is never part of the key.** You can move code around in a file and its entries still match.
- **An entry answers for one finding.** Where a claim says the same thing twice about one file, the list holds two identical entries. A third finding of that shape fails until it is recorded too.
- **A few claims are keyed on the file alone.** They report at most one thing about a file, such as a directory that holds too many. The message spells out the current detail, and that changes while the problem stands. The entry stays accepted until the finding is gone.
- **Three claims are never recorded.** They are the-analysis-reached-files, every-delegated-tool-ran and no-change-outgrows-its-review. So a broken config that analyses nothing cannot be accepted by accident.

Sometimes an entry stops matching although nothing was fixed. Upgrading trueup can change how a claim words a finding, and the message is part of the key. The run tells the two cases apart for you:

- **The claim no longer reports this.** You fixed it, and the update drops the entry.
- **The claim still reports on this file in other words.** It may be the same problem, so read that finding first. The update records the new wording.

## Why there are no suppression comments

The baseline is the only way to accept a finding. There is no comment you can put in a file to make one go quiet. Nobody goes back to such a comment, while a baseline entry fails the run as soon as its violation is gone.

:::caution
Please do not baseline an import that only your build tool can resolve. It fails on every run, so the entry never goes away. Declare it in [externals](/concepts/boundaries/#imports-your-build-tool-supplies) instead.
:::
