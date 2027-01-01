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

When you fix a violation that is in the baseline, the next run ends with exit code 2. Nothing has gone wrong. The record only needs to get shorter too, and this command removes what is no longer true:

```sh
npx trueup --prune-baseline
```

```
removed 1 entry from trueup.baseline.json · 0 left

every-import-respects-its-zone-boundary     1 removed
    src/engine/runner.ts  is engine and may not reach domain: thing from src/domain/thing.ts
```

- **It accepts nothing.** A new violation fails before the command and after it, so an agent can run it without asking you.
- **It does not interrupt you.** A shorter baseline only makes the check stricter, so the guard says nothing. Any other change of the file by a command [is shown to you](/agents/protection/#when-a-shell-command-changes-a-rulebook).
- **It removes nothing after a broken run.** When a linter could not start, its entries only look fixed.

The check fails here on purpose. Otherwise the baseline slowly fills with exemptions nobody dares to delete.

## When you accept something new

Running `--update-baseline` again accepts everything the check finds at that moment. Every update after the first names each entry it added:

```
accepted 2 findings into trueup.baseline.json · 1 new

every-import-respects-its-zone-boundary     1 new
    src/engine/report.ts  is engine and may not reach domain: thing from src/domain/thing.ts
```

A baseline that grows is a decision to live with something new. Please read that list before you commit the file.

### What an entry remembers

An entry is matched by three things: the [claim](/start/reports/), the file and the message.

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

- **The line number does not count.** You can move code around in a file and its entries still match.
- **An entry answers for one finding.** When a claim says the same thing twice about one file, the list holds two identical entries. A third finding of that kind fails.
- **Two claims look only at the file.** They are no-directory-holds-too-many-files and no-file-serves-two-readerships. A folder you recorded can go on growing, and the run stays green.
- **Three claims are never recorded.** They are the-analysis-reached-files, every-delegated-tool-ran and no-change-outgrows-its-review. So nobody can accept a broken run by accident.

After an upgrade of trueup, an entry can stop matching because the claim words its finding differently. The run then says that the claim still reports on this file in other words. Read that finding before you change the baseline, since it may be the same problem or a new one. Removing the old entry leaves the finding as an error, and only an update accepts it in its new words.

## Why there are no suppression comments

The baseline is the only way to accept a finding. There is no comment you can put in a file to make one go quiet. Nobody goes back to such a comment, while a baseline entry fails the run as soon as its violation is gone.

:::caution
Please do not baseline an import that only your build tool can resolve. It fails on every run, so the entry never goes away. Declare it in [externals](/concepts/boundaries/#imports-your-build-tool-supplies) instead.
:::
