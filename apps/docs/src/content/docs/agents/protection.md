---
title: Protecting the rules
description: An agent that wants to change your rulebook, your baseline or the hook settings has to ask you first.
claims:
  - no-edit-changes-the-rules-themselves#the-rulebook-goes-through-you
---

A check can be passed in two ways: fix the code, or loosen the rule. The second is one edit in one file, and an agent told to get the build green can find it quickly. So the guard stops such an edit and hands the decision to you.

It works as soon as [the hook](/agents/guard/#setting-up-the-hook) is set up.

## The rulebook goes through you

Your rulebook is the file your rules are read from, at the root of the project or inside one package. When an agent wants to edit it, you see this:

```
This edit needs your approval under the project's architecture rules.

no-edit-changes-the-rules-themselves  trueup.yaml
  An agent is asking to change a protected file.

  Approve it if this is setup, or a change you meant to make.

  Refuse it if a check was failing just before this. Editing this file is how a failing check gets switched off.
```

In a permission mode that asks you nothing, the edit is refused instead. Those modes are acceptEdits, auto, dontAsk and bypassPermissions.

These files are covered with no configuration at all:

- **Every rulebook in the project.** An edit there can widen the boundary that objected. The first rulebook of a new package counts too.
- **Every rule file that a trueup.yaml names**, also before the file exists. An edit there can empty [the rule](/checks/custom-rules/#rules-in-a-yaml-config).
- **Every file that such a rule file imports by its path**, directly or through another file. An edit there can empty the rule just as well. The same holds for a file that a config in code imports, such as a trueup.config.ts.
- **The baseline.** An edit there can record the violation as already known.
- **The hook settings of Claude Code**, at the root and in each package. An edit there can switch the guard itself off. The files are .claude/settings.json and .claude/settings.local.json.

Some files behind a rule are not covered:

- **A package that is imported by its name**, also one of your own workspace.
- **A file that a rule only reads**, such as a list of words.
- **A file that gives only a type.** It cannot change what the rule does.

Name such a file yourself, like anything else that should come to you first:

```yaml
protect: [.github/workflows/**, CLAUDE.md]
```

You still edit all of these yourself, directly. The hook only sees the tools an agent works with, and [the tools of Serena](/agents/guard/#if-you-use-serena) only when its matcher names them.

A change by a shell command cannot be refused, because a command does not reliably say which files it will touch. So the guard compares the protected files before and after it, and [shows you what changed](#when-a-shell-command-changes-a-rulebook).

### Opening single files

The settings files hold more than hooks, so an agent that wants to add a permission there asks you too. If that happens often, name them as exceptions.

```yaml
protect:
  except: [.claude/settings.json, .claude/settings.local.json]
```

An agent may then edit these two files in every permission mode, and with a shell command as well. You get no message about it. Everything else stays held as before.

Be aware of what this pair gives up. The hooks that start the guard stand in those files, so an agent that may edit them can also switch the guard off. That is why every report names what you opened.

An exception wins over the list of paths, so it can also free one part of a folder you hold. Patterns are read from the root of the project. To open the same file in every package as well, start the pattern with two stars, as in `"**/.claude/settings.json"`, and keep the quotes.

A rule may also import a file of your product, and an agent then asks you about every change there. If that is too often, name that file as an exception.

### Handing the rulebook over

You can also open everything at once. That fits when a rule change [waits for you on the pull request](#making-a-rule-change-wait-on-github) anyway, or when you run unattended and would rather the agent kept going.

```yaml
protect:
  decision: allow
```

Every rule on this site then becomes optional to the agent it is meant to constrain. So every report says that the rulebook is unguarded.

### When nobody is there to answer

In the default mode with nobody at the desk, the prompt waits, and so does the agent. Ask for a refusal outright instead:

```yaml
protect:
  paths: [CLAUDE.md]
  decision: deny
```

Without paths, the decision covers only the files that need no configuration.

### When a shell command changes a rulebook

An agent can also change a rulebook with a command such as `rm` or `mv`, or with a script. Claude Code shows you afterwards what is different, and the agent hears about it too.

```
Protected files changed while a shell command was running.

  removed  packages/cart/trueup.yaml

trueup left them as they are. Undo what you did not want.
```

A change is named even when the same command commits it. After a switch to another git branch, the message also says which branch git left and which one it went to.

One change is not named, because it only makes the check stricter: a command that takes entries out of the baseline and does nothing else to it. Deleting the whole file is named.

These changes reach you later or not at all:

- **A command you cancel, or one that goes on in the background.** The message comes with the next shell command. It may then also name a change you made yourself in the meantime.
- **A program the command leaves running behind it.** A change it makes later may go unnoticed.
- **A command that switches the hooks off and then goes on for some seconds.** Claude Code reads its settings again in the meantime, so nothing is compared.
- **A file in another git worktree.** Only the project your session is in is compared.

### Holding the files against a shell command

To stop such a change from happening at all, use the sandbox of Claude Code. It is off until you turn it on, and it holds for every program a command starts. The settings go in .claude/settings.json:

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "filesystem": {
      "denyWrite": [
        "./trueup.yaml",
        "./trueup.config.*",
        "./packages/*/trueup.yaml",
        "./packages/*/trueup.config.*",
        "./trueup.baseline.json"
      ]
    }
  }
}
```

Without the second setting, an agent may ask to run a refused command again outside the sandbox.

- **Keep both forms of the config in the list.** When a trueup.config.ts and a trueup.yaml stand in one folder, the first one counts. Without its entry, a command could create that file and replace your rules.
- **A file that does not exist yet is held too.** We tried this on macOS, in the main folder and in a new package.
- **Add your rule files and what they import.** The list above does not know them.
- **The hook settings need no entry.** The sandbox refused a command's writes to both files by itself when we tried it on macOS.
- **The star works on macOS only.** On Linux, and on Windows under WSL2, name each file in full, with trueup.config.ts, trueup.config.js and trueup.config.mjs for every package. We have not tried there whether the sandbox holds a file that does not exist yet.
- **A star lets a command move a whole package.** The rulebook travels with its folder, and the sandbox does not object to that. The guard's message afterwards is how you hear about it. An entry with the full name refused the move when we tried it on macOS.
- **It limits more than these files.** Network access is restricted too, so read [its own guide](https://code.claude.com/docs/en/sandboxing) before you turn it on.

Your own Claude Code settings, in your home folder, can switch off the hooks of every project. This line in the project's .claude/settings.json keeps its hooks running, whatever those settings say:

```json
"disableAllHooks": false
```

### Making a rule change wait on GitHub

The hook works in a session on the machine that has it. A changed rulebook can still arrive in a pull request from another machine. GitHub can hold such a pull request until you approve it.

First name yourself as the owner of the files that decide what is checked:

```
# .github/CODEOWNERS
trueup.config.*            @your-name
trueup.yaml                @your-name
trueup.baseline.json       @your-name
**/.claude/settings*.json  @your-name
/.github/                  @your-name
```

The file alone only asks you for a review, and the pull request can be merged without it. So open the ruleset of your main branch. Let it require a pull request before merging, and in the same place a [review from code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).

- **Give your agent an account of its own.** GitHub lets nobody approve their own pull request. When the agent opens it under your account, you count as its author. An account without admin rights cannot change the ruleset either.
- **Give your own rule files a line too.** When they stand in files of their own, a change there changes what is checked.
- **Keep these lines at the end of the file.** When several lines match a file, the last one names the owner.
- **The last line protects the file itself.** It also covers the workflows that run your checks.

GitLab has [code owners](https://docs.gitlab.com/user/project/codeowners/) too, in the Premium and Ultimate plans.
