---
title: Move to trueup.yaml
description: Let trueup write the YAML config from your TypeScript one, then switch when the two agree.
---

If your config is a trueup.config.ts and you would rather have [a trueup.yaml](/reference/config/#the-config-as-yaml), one command writes it for you. There is no need to move, because a config in TypeScript keeps working.

Save the report of today first, so you can compare later:

```sh
npx trueup > before.txt
```

Then write the new files, on your own machine and not in CI:

```sh
npx trueup migrate
```

You get a trueup.yaml beside your config, and in [a workspace](/concepts/monorepos/) one beside the config of every package. A package that already uses a trueup.yaml is left as it is. Before anything is written, the command reads the new text back and compares it with your old settings.

```
wrote trueup.yaml

The old files are unchanged and still in force. Deleting them is the switch:
  trueup.config.ts

Before you delete them:
Comments did not move. Copy the ones you need:
  trueup.config.ts, line 10
These lines calculate a value, for example from the environment. The new file holds the result of this run:
  trueup.config.ts, line 14
These rule files lie in no zone, which the check reports after the switch. Give each one a zone:
  rules/prices-in-cents.ts
These lines name an old file. Write trueup.yaml there instead:
  .github/CODEOWNERS, line 1
```

## Before you delete the old files

Go through the list the command printed. These points need more than a glance:

- **Lines that calculate a value.** Check that the new file holds the value you want on every machine. The line in the output above is a `write` option that is off in CI. It is written as true on your machine, and [trueup keeps it off in CI](/integrations/linters/#letting-a-linter-fix-what-it-can). Run the command in CI and it is written as false, so it is off everywhere.
- **The files that protect your config.** Change the name in CODEOWNERS and in [the sandbox settings](/agents/protection/#holding-the-files-against-a-shell-command), and add your rule files there.
- **The config of fallow.** The command lists each line there that names an old file. Put your rule files in its place, or fallow reports them as unused. It found them through the imports of the old config, and a trueup.yaml imports nothing. Without rule files, remove the old name.

For the rule file in the output above, the entry in fallow's config becomes this:

```json
{ "supportEntry": ["rules/*.ts"] }
```

## Making the switch

While both files are there, the old one counts, and every run says so:

```
notice    trueup.yaml is not in force: trueup.config.ts counts while both files are there. Delete trueup.config.ts to switch to the new file.
```

Delete the old files, then compare the two reports:

```sh
npx trueup > after.txt
diff before.txt after.txt
```

No output means that both reports are the same. If a rule reports something else than before, bring the old file back from git, and it counts again.

Then install the new version in every other checkout of the project, such as those of your colleagues. A trueup older than 0.23.0 does not know the trueup.yaml. Its guard lets an agent change that file and says nothing.

One difference in the reports is expected. A few findings name a config file, such as [a grant with no dependency](/concepts/monorepos/#a-grant-with-no-dependency), and they name the new file now. If you recorded one in [the baseline](/agents/baseline/), it fails as new, and the command listed the old file it is about. Once that is the only difference left, record it again:

```sh
npx trueup --update-baseline
```

## When it writes nothing

Some things in a TypeScript config have no place in YAML. If one file holds such a thing, no file is written at all, and you get every obstacle with what to do about it:

```
nothing was written, because trueup.yaml cannot say the same as this file yet

trueup.config.ts
  boundaries[0].governs has no place in trueup.yaml. Add the zones that the rule leaves alone to allow, and remove governs.
  rules[0] is the rule first from ./rules/two.ts, which exports 2 rules. Give each rule a file of its own. The new file needs a zone, and your tsconfig.json has to include it.
  rules[1] is the rule no-raw-sql, which no imported file exports. Move it to a file of its own, export it there and import it. The new file needs a zone, and your tsconfig.json has to include it.
```

Change the old config as it says, then run the command again. The section on [rules in a YAML config](/checks/custom-rules/#rules-in-a-yaml-config) shows what a rule file looks like.

Two things cannot move at all: a runner you made or changed by hand, and changes that come from somewhere other than git. If you need one of them, stay with the TypeScript file.

The command also stops in two other cases, and changes no file:

- **An old config has a trueup.yaml beside it.** That is an earlier move you have not finished. Delete the old file to switch, or delete the trueup.yaml to have it written again.
- **Every config is a trueup.yaml already.** Nothing is left to move.

### In a script

The exit code is 0 when the files are written. It is 1 when something stands in the way or a file cannot be written. It is 4 for an argument the command does not know, or when a trueup.yaml stands beside an old config or nothing is left to move. It is 5 when the config or the baseline cannot be read, and nothing is written then either.
