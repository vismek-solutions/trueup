---
title: Stopping an edit before it lands
description: A check that reads a proposed edit, works out what it would do, and can turn it down.
claims:
  - no-edit-changes-the-rules-themselves#the-rulebook-goes-through-you
---

Claude Code can run a command of your choosing before it saves a file, and cancel the write if that command objects. The guard is that command.

It reads the edit the agent is proposing, applies it to a copy of the file in memory, and checks the result against the rest of your project. Your file on disk is untouched while that happens.

## Setting up the hook

The settings go in .claude/settings.json in your project root. Create the file if it is not there. If it already has a hooks key, merge these entries into it rather than replacing them.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit|Bash|PowerShell",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Bash|PowerShell",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      }
    ],
    "PostToolUseFailure": [
      {
        "matcher": "Bash|PowerShell",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      }
    ]
  }
}
```

Claude Code reads this file again within seconds, so the guard starts in the same session that adds it. If an agent sets up your project, have it finish the rulebook first and add these entries last.

From then on, a refused edit comes back to the agent as its tool result, and the agent corrects it inside the same turn. The refusal ends with what the file may reach, not only with what it may not.

```
<claim name="every-import-respects-its-zone-boundary" file="src/engine/table.ts" errors="1">
<findings>
* is engine and may not reach domain: Warrant from src/domain/warrant.ts
</findings>
<guidance>
Code in one zone reached a symbol declared in a zone it may not reach. …
</guidance>
</claim>

<reach from="engine">
* shared
* engine
</reach>
```

### If you use Serena

[Serena](https://github.com/oraios/serena) is an MCP server that edits code through a language server. If you have not deliberately installed it, you do not have it.

Its tools need a longer matcher before the write, and one more entry after it. The other entries stay as they are.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit|Bash|PowerShell|mcp__serena__replace_content",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "mcp__serena__(replace_content|replace_symbol_body|replace_in_files|insert_after_symbol|insert_before_symbol|rename_symbol|safe_delete_symbol)",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      }
    ]
  }
}
```

### If you use Cursor

Cursor, which its own documentation calls Grok Build, runs the hooks in .claude/settings.json too. Keep the entries in that one file. A copy in .cursor/hooks.json runs the guard a second time on every edit.

The setting that allows this is on by default. It is called "Include Third-Party Plugins, Skills, and Other Configs", and it stands under Agents, in the section Third-Party Imports.

What differs from Claude Code:

- **A question to you becomes a refusal.** Cursor lets a write through when a hook asks for approval, so the guard refuses there instead.
- **Notices reach only the agent.** Claude Code shows them to you as well.
- **Messages about shell commands are untested.** Cursor describes the same hooks for its shell tool, but nobody has tried them there.

### Trying an edit by hand

The hook hands the proposed edit to the guard on standard input, so you can try one without an agent. Save the edit as a file, here named edit.json:

```json
{
  "hook_event_name": "PreToolUse",
  "tool_name": "Write",
  "tool_input": {
    "file_path": "src/api/cart.ts",
    "content": "import { priceOf } from \"../domain/price\";\n\nexport const total = priceOf(1200);\n"
  }
}
```

```sh
npx trueup guard < edit.json
```

```
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"This edit is refused by the project's architecture rules.\n\n<claim name=\"every-import-respects-its-zone-boundary\" file=\"src/api/cart.ts\" errors=\"1\">\n<findings>\n* is api and may not reach domain: priceOf from src/domain/price.ts\n</findings> …"}}
```

An edit that may land prints nothing, unless the agent has to know something before its next one.

### Why the guard runs before and after

The guard has to know what the file would look like after the edit. A find and replace is something it can reproduce exactly, so edits of that kind are checked before the write and refused. An edit such as "replace this function's body" depends on the language server's idea of where the function ends. Those are checked immediately after the write and come back as a correction.

A protected file is the exception, because whether it may change does not depend on the result. Any edit that reaches the first hook is stopped there. That includes a replacement by regular expression, which for every other file is checked after the write.

If such an edit is written after all, the second hook speaks up, because it cannot see whether you approved it. The agent is told to go on if you did, and otherwise to leave the edit in place until you have decided.

A shell command needs both hooks too. The first notes how the protected files stand, and the second compares. Claude Code reports a command that ends with an error as an event of its own, so the settings name that event as well.

### What the guard keeps between edits

The .trueup-cache folder at the project root is the guard's, and deleting it is always safe. It carries its own ignore file, so git never shows it.

The guard checks the whole project on every edit, so reading each file again would cost every edit the same parse. What it learns from a file is kept there and reused while the file's text is unchanged. The full check writes and reads the same folder, so a run in your gate keeps the guard's next edit quick.

### A session that changes folders

An agent moves around while it works, and the hook starts in whatever folder the session is in. The rules do not move with it. An edit is judged by the root rulebook of the project that holds the file, whether the session is at the root, inside a package or somewhere else entirely.

The full check finds its rulebook the same way. Started inside a package, it checks the whole project and not that package alone.

### Edits in another worktree

A git worktree is a second checkout of the same repository in a directory of its own, often used so that several agents can work side by side. An edit to a file in one is judged by that worktree's own rulebook and baseline. Those are the ones its own check reads before the work lands, so the guard and that check agree.

Write and Edit need nothing extra.

A Serena server needs more care, because it names files relative to the project it was started on and the hook is never told which project that was. A server bound to a worktree therefore gets a hook of its own that starts in that worktree. Claude Code lets a subagent file carry hooks that run only while that subagent does, which suits an agent given its own server.

```yaml
---
name: builder-1
mcpServers:
  - serena-wt:
      type: stdio
      command: serena
      args: ["start-mcp-server", "--context", "claude-code", "--project", "/work/slots/1"]
hooks:
  PreToolUse:
    - matcher: "mcp__serena-wt__replace_content"
      hooks:
        - type: command
          command: cd /work/slots/1 && npx trueup guard
  PostToolUse:
    - matcher: "mcp__serena-wt__(replace_content|replace_symbol_body|replace_in_files|insert_after_symbol|insert_before_symbol|rename_symbol|safe_delete_symbol)"
      hooks:
        - type: command
          command: cd /work/slots/1 && npx trueup guard
---
```

The guard reads the tool name that follows the server's, so a server registered under any name is checked the same way. The project's own hooks in .claude/settings.json should keep naming only the main server. They start in the main checkout, so they would read a worktree server's paths as files of the main checkout and judge the wrong file.

## What blocks and what does not

Only findings on the file being written can block it. If a violation somewhere else were enough, no edit in an existing codebase would ever land.

The guard judges the whole file as it would be after the edit. A finding that was in the file before blocks the edit too, and the refusal says that it is not new. Fix it in the same edit or in one before it.

A new file is judged with the files that import it already, so a finding about who reads it can block the write that creates it. The guard matches those imports by their path. It misses one that goes through `exports` or `imports` in a package.json, or through a path alias without a star. The full check sees those as well.

These edits go through:

- **An edit that leaves a recorded problem where it was.** The [baseline](/agents/baseline/) lists the problems you have agreed to live with for now.
- **An edit the guard cannot make sense of.** That is an edit it cannot read, a missing config, or a file type you do not analyse.
- **Every edit while a rulebook cannot be read.** The guard says so on each one, and [names the mistake](#when-a-rulebook-cannot-be-read).
- **An edit that only your linter would object to.** Tools that trueup starts for you run in the full check, not on every edit.
- **An edit that causes a finding in another file, or a cycle between zones.** The agent gets [a note about it](#when-an-edit-causes-a-finding-in-another-file) at once.

### When an edit causes a finding in another file

Some checks count who reads a file, so a new import can cause a finding in the file it names. Here the page of the cart was the first to use a shared function:

```
This edit goes through, but it causes a finding in another file.

  no-value-is-declared-away-from-its-only-consumer  src/shared/price.ts
    declares formatPrice, used only by src/cart/page.ts, so the file is in the wrong directory rather than the declaration

Do this next:
- If this edit is one step of a move, or another reader follows, go on.
- If not, settle it now. Until then, the full check fails and any other edit of that file is refused.

To see the remedy, run:
  trueup --next=no-value-is-declared-away-from-its-only-consumer
```

The edit still lands, because the next one often settles the finding. A move or a rename passes through such a state, and so does shared code whose second reader is not written yet.

- **The note comes from the checks that count readers.** They are the [colocation check](/checks/placement/#colocation-code-with-only-one-customer), the [check on two audiences](/checks/placement/#one-file-answering-to-two-audiences), and the checks on [exports for tests](/checks/placement/#exports-that-exist-only-for-a-test) and on [internals a test reaches](/checks/placement/#tests-that-reach-an-internal).
- **A finding is announced once.** If it stood before the edit, the agent hears nothing.
- **An edit that takes a reader away brings no note.** The file it stops reading may still get a finding, and the full check reports that.
- **The edit has to be checked before the write.** The guard cannot tell what an edit caused when it [sees the file only afterwards](#why-the-guard-runs-before-and-after).

An import can also close a [cycle between zones](/concepts/boundaries/#zones-that-depend-on-each-other), or pull one more zone into it. No single file holds that finding, so it gets a note of its own:

```
This edit goes through, but it causes a finding that no single file holds.

  no-zones-form-a-cycle
    zones catalog and checkout form an import cycle

Do this next:
- If this edit is one step of a move, go on.
- If not, settle it now. Until then, the full check fails.

To see the remedy, run:
  trueup --next=no-zones-form-a-cycle
```

A check that [waits for the full check](#claims-that-can-wait-for-the-full-check) causes no note either, so that is how you switch the note off.

### Claims that can wait for the full check

Some findings are true while work is in flight and gone once it is finished. A component can name a class before its stylesheet exists, or a file can import one that is written next. Refusing those edits forces an order on the agent that the work itself does not need.

You can name the claims that may wait, and the guard lets them through on every write, to a new file or an existing one.

```ts
deferAtWrite: ["every-import-resolves", "every-imported-name-is-exported"]
```

The full check still reports them, so the work cannot be called done while one is left. Every claim you leave out still refuses at write time. A name that matches no claim changes nothing, and the report says so, which is how a misspelt name shows up.

Deferring an import has one cost worth knowing. An import that does not resolve gives the analysis no edge, so the boundary and isolation rules have nothing to judge in it. Once the file it names exists, those findings show at the full check rather than at the write.

Three more checks depend on the order of the edits:

- **The [colocation check](/checks/placement/#colocation-code-with-only-one-customer) counts readers.** It refuses shared code that has one reader so far, also in a new file. Write the second reader first.
- **The [check on exports for tests](/checks/placement/#exports-that-exist-only-for-a-test) counts them too.** It refuses code that only its test imports so far. Write the code that calls it first.
- **The [duplication check](/checks/duplication/#the-order-when-the-guard-is-installed) compares files.** It refuses a copy in a file that exists already, while the old one still stands.

Any of the three can wait as well. With colocation and duplication on the list, an agent can add the new copy first, change the imports, and delete the old copy last. The code works after every step.

```ts
deferAtWrite: ["no-value-is-declared-away-from-its-only-consumer", "no-declaration-is-written-twice"]
```

The price is that the agent learns of a real copy, or of code in the wrong place, only from the full check.

Some findings wait without being named:

- **A recorded finding under new words.** An edit can close part of what a check was saying, and the check then words the rest differently. When a claim retires one of its own baseline entries on that file in the same run, the finding left standing counts as the recorded one. A full run still fails until the baseline catches up.
- **A copy in a file that does not exist yet.** A new file holding a declaration that still stands somewhere else is a move half done. The write lands, and the agent is told to delete the old copy next. [The duplication check](/checks/duplication/#the-order-when-the-guard-is-installed) keeps failing until that is done. A copy landing in a file that already exists is still refused.

### When a rulebook cannot be read

One rulebook with a mistake in it stops the whole check, because rules that did not load cannot judge anything. The cause is usually small: a typo, an import that points nowhere, or a new package folder with no rulebook yet.

Ordinary edits go through while that lasts. The agent gets this notice on each one, and Claude Code shows it to you as well.

```
trueup did not check this edit, because a rulebook could not be read.

  packages/checkout matches a `members` pattern but holds no configuration file

Until it is repaired, no edit is checked. The rulebooks, the baseline, the hook settings and the files listed under `protect` are still protected as usual.
```

The last line is true because protection needs only the rulebook at the root. When that is the one with the mistake, nothing says what to protect, and the notice ends another way:

```
Until it is repaired, no edit is checked and no file is protected.
```

An agent can propose the repair of a package's rulebook, and you approve it like any other change to a rulebook. In a mode that asks you nothing that edit is refused, so the repair is yours to make.

A damaged baseline is treated the same way, and a merge conflict left in the file is the usual cause. Without the baseline, no run can tell a problem you accepted from a new one. The notice then names the baseline, and your files stay protected.

## The rulebook goes through you

Your rulebook is the file your rules are read from, either at the root of the project or inside one package. Any rule on this site can be switched off by editing it.

An edit to the rulebook is the one edit the guard will not settle by itself. It stops that edit, and hands the decision to you.

```
This edit needs your approval under the project's architecture rules.

no-edit-changes-the-rules-themselves  trueup.config.ts
  An agent is asking to change a protected file.

  Approve it if this is setup, or a change you meant to make.

  Refuse it if a check was failing just before this. Editing this file is how a failing check gets switched off.
```

In a permission mode that asks you nothing, such as acceptEdits or auto, the edit is refused instead.

Some files are covered with no configuration at all, because each of them can make a failing check pass without touching any code:

- **Every rulebook in the project.** An edit there can widen the boundary that objected.
- **The baseline.** An edit there can record the violation as already known.
- **The hook settings of Claude Code**, at the root and in each package. An edit there can switch the guard itself off. The files are .claude/settings.json and .claude/settings.local.json, because one line in the second file stops every hook in the first.

Anything else that should come to you first, you can name.

```ts
protect: [".github/workflows/**", "CLAUDE.md"]
```

You still edit all of these yourself, directly. The hook only sees the tools an agent works with.

The settings files hold more than hooks, so an agent that wants to add a permission there asks you too. If that happens often, you can [open single files](#opening-single-files) to it.

A shell command is the one thing the guard cannot refuse, because a command does not reliably say which files it will touch. It compares the protected files before and after each command instead, and [shows you what changed](#when-a-shell-command-changes-a-rulebook).

### Opening single files

A file the guard holds may be everyday work for your agent. Name such a file as an exception.

```ts
protect: { except: [".claude/settings.json", ".claude/settings.local.json"] }
```

An agent may then edit these two files in every permission mode, and a shell command that changes them causes no message. Everything else stays held as before.

Be aware of what this pair gives up. The hooks that start the guard stand in those files, so an agent that may edit them can also switch the guard off. That is why every report names what you opened.

An exception wins over the list of paths, so it can also free one part of a folder you hold.

```ts
protect: { paths: ["docs/**"], except: ["docs/drafts/**"] }
```

Patterns are read from the root of the project. To open the same file in every package as well, start the pattern with two stars, as in `**/.claude/settings.json`.

### Handing the rulebook over

You can also open everything at once. That is the answer if the prompt is friction you do not want. Perhaps a rule change [waits for you on the pull request](#making-a-rule-change-wait-on-github) anyway, or you run unattended and would rather the agent kept going.

```ts
protect: { decision: "allow" }
```

An agent may then edit the rulebook, the baseline and the hook settings freely, in every permission mode. Every rule on this site becomes optional to the thing it is meant to constrain. An agent told to get the build green can widen the boundary it broke a moment ago, or record the violation as already known, and both are one edit away.

So every report says that the rulebook is unguarded.

### When nobody is there to answer

The modes that ask you nothing are acceptEdits, auto, dontAsk and bypassPermissions. There the prompt becomes a refusal on its own, and you do not configure that.

That leaves default mode with nobody at the desk. The prompt waits, and so does the agent. If that costs you more than agent-driven setup is worth, ask for a refusal outright.

```ts
protect: { paths: ["CLAUDE.md"], decision: "deny" }
```

A decision without paths hardens the files that are always covered, and names nothing else.

### When a shell command changes a rulebook

An agent can also change a rulebook with a shell command such as `rm` or `mv`, or with a script. Claude Code shows you afterwards what is different.

```
Protected files changed while a shell command was running.

  removed  packages/cart/trueup.config.ts

trueup left them as they are. Undo what you did not want.
```

The agent hears about it too. It is told to go on if you asked for the change, and otherwise to leave the files alone until you have decided.

- **A commit hides nothing.** The files are compared with how they stood before the command, so a change is named even when the same command commits it.
- **Moving or deleting a whole package counts.** Its rulebook goes with the folder, and the message lists it as removed.
- **A switch to another git branch is named.** The files may only look the way they do on that branch, so the message also says which branch git left and which one it went to.

Each shell command takes a fraction of a second longer, since the guard runs once before it and once after.

These changes reach you later or not at all:

- **A command you cancel, or one that goes on in the background.** The message comes with the next shell command. It may then also name a change you made or approved yourself in the meantime.
- **A program the command leaves running behind it.** A change it makes later may go unnoticed.
- **A command that switches the hooks off and then goes on for some seconds.** Claude Code reads its settings again in the meantime, so the guard is not started a second time and nothing is compared.
- **A file in another git worktree.** Only the project your session is in is compared.

### Holding the files against a shell command

To stop such a change from happening at all, use the sandbox of Claude Code. It is off until you turn it on, and it holds for every program a command starts. The settings go in .claude/settings.json:

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "filesystem": {
      "denyWrite": ["./trueup.config.ts", "./packages/*/trueup.config.ts", "./trueup.baseline.json"]
    }
  }
}
```

The second setting matters as much as the first. Without it, an agent may ask to run a refused command again outside the sandbox.

- **The hook settings need no entry.** The sandbox refused a command's writes to both files by itself when we tried it on macOS.
- **The star works on macOS only.** On Linux, and on Windows under WSL2, name the rulebook of each package in full.
- **Moving a whole package still works.** The rulebook travels with its folder, and the sandbox does not object to that. The guard's message afterwards is how you hear about it.
- **It limits more than these files.** Network access is restricted too, so read [its own guide](https://code.claude.com/docs/en/sandboxing) before you turn it on.

Your own Claude Code settings, in your home folder, can switch off the hooks of every project. This line in the project's .claude/settings.json keeps its hooks running, whatever those settings say:

```json
"disableAllHooks": false
```

### Making a rule change wait on GitHub

The hook works in a session on the machine that has it. A changed rulebook can still arrive in a pull request, from another machine or from a shell command nobody looked at. GitHub can hold such a pull request until you approve it.

First name yourself as the owner of the files that decide what is checked:

```
# .github/CODEOWNERS
trueup.config.*            @your-name
trueup.baseline.json       @your-name
**/.claude/settings*.json  @your-name
/.github/                  @your-name
```

The file alone only asks you for a review, and the pull request can be merged without it. So open the ruleset of your main branch. Let it require a pull request before merging, and in the same place a [review from code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).

- **Give your agent an account of its own.** GitHub lets nobody approve their own pull request. When the agent opens it under your account, you count as its author. An account without admin rights cannot change the ruleset either.
- **Keep these lines at the end of the file.** When several lines match a file, the last one names the owner.
- **The last line protects the file itself.** GitHub reads the version on your main branch, so a pull request cannot remove you and use that at once. The same line covers the workflows that run your checks.

GitLab has [code owners](https://docs.gitlab.com/user/project/codeowners/) too, in the Premium and Ultimate plans.

### Files the analysis never reads

The protection also covers files the analysis would never open: a JSON file, a YAML file, anything outside the include setting.

It covers a rulebook before the file exists, too. The first rulebook of a new package comes to you the way a change to an old one does. So does one written in place of a rulebook that was deleted or renamed. If the root does not name the package's folder yet, the edit is refused instead, and the agent is told to [name it first](/concepts/monorepos/#adding-a-package-later).

The letter case of a name makes no difference. macOS and Windows open claude.md and CLAUDE.md as the same file, so the guard holds both.
