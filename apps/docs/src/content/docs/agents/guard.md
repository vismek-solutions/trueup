---
title: Stopping an edit before it lands
description: A check that reads a proposed edit, works out what it would do, and can turn it down.
claims:
  - no-edit-changes-the-rules-themselves
---

Claude Code can run a command of your choosing before it saves a file, and cancel the write if that command objects. The guard is that command.

It reads the edit the agent is proposing, applies it to a copy of the file in memory, and checks the result against the rest of your project. Your file on disk is untouched while that happens. It does not even have to exist yet.

## Setting up the hook

The settings go in .claude/settings.json in your project root. Create the file if it is not there. If it already has a hooks key, merge these entries into it rather than replacing them.

Cursor runs the hooks in this file too. Its own documentation now calls it Grok Build. The setting for this is named Third-Party Imports, under Agents, and it is on by default. Keep the entries in this one file. A copy in .cursor/hooks.json runs the guard a second time on every edit.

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
        "matcher": "Bash|PowerShell",
        "hooks": [{ "type": "command", "command": "npx trueup guard" }]
      },
      {
        "matcher": "mcp__serena__(replace_content|replace_symbol_body|replace_in_files|insert_after_symbol|insert_before_symbol|rename_symbol|safe_delete_symbol)",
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

Claude Code reads this file again within seconds, so the guard starts in the same session that adds it. If an agent sets up your project, have it finish the rulebook first and add these entries last. In a [mode that asks you nothing](#when-nobody-is-there-to-answer), the guard would refuse the agent's next correction to its own rulebook.

The agent gets the refusal as its tool result, carrying the same explanation the report prints. It corrects course inside the same turn. Nothing lands on disk, and nothing has to travel through you first.

A refusal ends with what the file may reach, not only with what it may not.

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

An agent that hears only no will guess at where the code should go instead. That list of allowed zones saves it the guess.

A matcher lists the tools an entry applies to:

- **Write and Edit** are the tools Claude Code edits files with.
- **Bash and PowerShell** run shell commands. They stand under all three events, because the guard compares your protected files [before and after a command](#when-a-shell-command-changes-a-rulebook).
- **The names that start with mcp** belong to [Serena](https://github.com/oraios/serena), an MCP server that edits code through a language server. If you have not deliberately installed it, you do not have it, so drop the entry that holds only those names.

## What blocks and what does not

Only findings on the file being written can block it. A violation somewhere else is not this edit's problem, and if it were enough to block, no edit in an existing codebase would ever land.

The hook payload arrives on standard input, so you can try a proposed edit by hand:

```sh
npx trueup guard < add-price-to-cart.json
```

```
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"This edit is refused by the project's architecture rules.\n\nevery-import-respects-its-zone-boundary  src/api/cart.ts\n  is api and may not reach domain: priceOf from src/domain/price.ts …"}}
```

The guard judges the whole file as it would be after the edit. A finding that was in the file before blocks the edit too, and the refusal says that it is not new:

```
<claim name="no-declaration-is-written-twice" file="src/api/cart.ts" errors="1">
<findings>
* already there before this edit: declares withTax, which is written the same way in src/domain/tax.ts, and a shared copy may live in api
</findings>
```

Fix such a finding in the same edit or in one before it.

Anything already in your baseline does not block either. A baseline is the recorded list of problems you have agreed to live with for now. Run the same command on an edit that leaves a recorded finding where it was, and it prints nothing at all.

A recorded finding that comes back under different words does not block either, and that matters for a fix landing in stages. The edit closes part of what a check was saying, the check then says something different about the same file, and the new wording is in no baseline. Refusing it would make the improving edit the one edit you cannot make.

So when a claim retires one of its own baseline entries on that file in the same run, the finding left standing counts as the recorded one under new words. A claim that retired nothing is forgiven nothing, and a full run still fails until the baseline catches up.

One rule stands down for a file that does not exist yet. A new file holding a declaration that still stands somewhere else is a move half done. Until the old one is deleted, it is impossible to tell from a copy. Blocking it had a worse effect than letting it through: it taught agents to reword the body until it stopped matching, which leaves two copies and no finding.

So the write lands, and [the duplication check](/checks/duplication/) keeps failing until the old copy is gone. Every other rule still applies to that file, and a copy landing in a file that already exists is still refused.

When the guard cannot make sense of the situation, it stands aside and lets the write happen. An edit it cannot read, a missing config, a file type you do not analyse: each of those allows the write. A guard that fell over on surprises would block every edit rather than the wrong ones.

One of those surprises is worth hearing about, so the guard speaks up for it: [a rulebook that cannot be read](#when-a-rulebook-cannot-be-read).

## Claims that can wait for the full check

Some findings are true while work is in flight and gone once it is finished. A component can name a class before its stylesheet exists, or a file can import one that is written next. Refusing those edits forces an order on the agent that the work itself does not need.

You can name the claims that may wait, and the guard lets them through on every write, to a new file or an existing one.

```ts
deferAtWrite: ["every-import-resolves", "every-imported-name-is-exported"]
```

The full check still reports them, so the work cannot be called done while one is left. Every claim you leave out still refuses at write time. The block an agent reads at session start lists the deferred claims too, so it knows a write that lands is not the last word.

Deferring an import has one cost worth knowing. An import that does not resolve gives the analysis no edge, so the boundary and isolation rules have nothing to judge in it. Once the file it names exists, those findings show at the full check rather than at the write.

A name that matches no claim the run makes changes nothing, and the guard keeps refusing that claim. The report says so, which is how a misspelt name shows up.

```
notice    deferAtWrite names every-import-resolve, which matches no claim this run makes, so the guard still refuses it
```

## The rulebook goes through you

Your rulebook is the file your rules are read from, either at the root of the project or inside one package. Any rule on this site can be switched off by editing it.

An edit to the rulebook is the one edit the guard will not settle by itself. It stops that edit, and hands the decision to you.

Some files are covered with no configuration at all, because each of them can make a failing check pass without touching any code:

- **Every rulebook in the project.** An edit there can widen the boundary that objected.
- **The baseline.** An edit there can record the violation as already known.
- **The hook settings of Claude Code**, at the root and in each package. An edit there can switch the guard itself off. The files are .claude/settings.json and .claude/settings.local.json, because one line in the second file stops every hook in the first.

The settings files hold more than hooks. An agent that wants to add a permission or change the model there asks you too. If that happens often, you can [open single files](#opening-single-files) to it.

They are covered before they exist, too. The first rulebook of a new package comes to you the way a change to an old one does. So does one written in place of a rulebook that was deleted or renamed. If the root does not name the package's folder yet, the edit is refused instead, and the agent is told to [name it first](/concepts/monorepos/#adding-a-package-later).

The default is a permission prompt, not a refusal.

```
This edit needs your approval under the project's architecture rules.

no-edit-changes-the-rules-themselves  trueup.config.ts
  An agent is asking to change a protected file.

  Approve it if this is setup, or a change you meant to make.

  Refuse it if a check was failing just before this. Editing this file is how a failing check gets switched off.
```

That keeps setup work possible. An agent can draft your zones, add one for a new directory, or wire up the hooks, and you approve each one. What it cannot do is quietly widen a rule that is failing right now, because the request reaches you along with the reason to look twice.

Anything else that should come to you first, you can name.

```ts
protect: [".github/workflows/**", "CLAUDE.md"]
```

The letter case of a name makes no difference. macOS and Windows open claude.md and CLAUDE.md as the same file, so the guard holds both.

Your own Claude Code settings, in your home folder, are outside the project and stay yours to manage. They can switch off the hooks of every project too. This line in the project's .claude/settings.json keeps its hooks running, whatever the settings in your home folder say:

```json
"disableAllHooks": false
```

## When nobody is there to answer

A prompt is a gate only while someone is at the keyboard. In the permission modes that ask you nothing, acceptEdits, auto, dontAsk and bypassPermissions, the prompt becomes a refusal on its own. Cursor lets a write through when a hook asks for approval, so under Cursor the prompt is always a refusal. You do not configure that. An unanswered prompt never turns into an approval either, because waiting would be a way past the guard.

That leaves default mode with nobody at the desk. The prompt waits, and so does the agent. If that costs you more than agent-driven setup is worth, ask for a refusal outright.

```ts
protect: { paths: ["CLAUDE.md"], decision: "deny" }
```

A decision on its own hardens the files that are always covered, without naming anything else, and it can depend on where the run is happening.

```ts
protect: { decision: process.env.CI === undefined ? "ask" : "deny" }
```

## Opening single files

A file the guard holds may be everyday work for your agent. If yours keeps its own permissions up to date, for example, you would approve the same kind of edit again and again. Name such a file as an exception.

```ts
protect: { except: [".claude/settings.json", ".claude/settings.local.json"] }
```

An agent may then edit these two files in every permission mode, and a shell command that changes them causes no message. Everything else stays held as before.

Be aware of what this pair gives up. The hooks that start the guard stand in those files, so an agent that may edit them can also switch the guard off. That is why every report names what you opened:

```
coverage  2 files · 0 edges · 0 symbol · 0 namespace · 0 external · 0 builtin · 0 unresolved
zones     all 2 · 0 unclassified
notice    protect makes an exception: an agent may edit .claude/settings.json, .claude/settings.local.json
```

An exception wins over the list of paths, so it can also free one part of a folder you hold.

```ts
protect: { paths: ["docs/**"], except: ["docs/drafts/**"] }
```

Patterns are read from the root of the project. To open the same file in every package as well, start the pattern with two stars, as in `**/.claude/settings.json`.

An exclamation mark in front of a pattern makes no exception here, although .gitignore reads it that way. It turns the pattern around, so the pattern stands for every other file. Both lists refuse it, and the message says what to write instead:

```
the rulebook was found but could not be read, so nothing was checked
  /home/you/shop/trueup.config.ts lists `!CLAUDE.md` in protect.except. The exclamation mark turns a pattern around, so it would open every other file to an agent. Name the files an agent may edit, without the mark.
  Until it loads, every rule it declares is off, and no run will say so.
```

Correct the line right away, because [no file is protected](#when-a-rulebook-cannot-be-read) until the rulebook loads again.

## Handing the rulebook over

You can also open everything at once. That is the answer if the prompt is friction you do not want. Perhaps you read the rulebook diff on the merge request anyway, or you run unattended and would rather the agent kept going.

```ts
protect: { decision: "allow" }
```

An agent may then edit the rulebook, the baseline and the hook settings freely, in every permission mode. Every rule on this site becomes optional to the thing it is meant to constrain. An agent told to get the build green can widen the boundary it broke a moment ago, or record the violation as already known, and both are one edit away.

So the report says so, on every run.

```
coverage  2 files · 0 edges · 0 symbol · 0 namespace · 0 external · 0 builtin · 0 unresolved
zones     all 2 · 0 unclassified
notice    the rulebook is unguarded: an agent may edit this config, the baseline and the hook settings
```

Choose allow when you have decided that a later review is your gate. If what you want is only for setup not to block overnight, ask is the setting for that.

## Files the analysis never reads

The guard runs before the filters for roots and file extensions. It also covers files the analysis would never open: a JSON file, a YAML file, anything outside the include setting.

It has no counterpart in a full run, because a snapshot of your code cannot show that the rulebook was edited on the way. This is the only rule that exists purely at write time.

You still edit these files yourself, directly. The hook only sees the tools an agent works with.

## When a shell command changes a rulebook

An agent can also change a rulebook with a shell command such as `rm` or `mv`, or with a script. The guard cannot refuse that, because a command does not reliably say which files it will touch. So it compares your protected files before and after each command, and Claude Code shows you what is different.

```
Protected files changed while a shell command was running.

  removed  packages/cart/trueup.config.ts

trueup left them as they are. Undo what you did not want.
```

The agent hears about it too. It is told to go on if you asked for the change, and otherwise to leave the files alone until you have decided.

- **A commit hides nothing.** The files are compared with how they stood before the command, so a change is named even when the same command commits it.
- **Moving or deleting a whole package counts.** Its rulebook goes with the folder, and the message lists it as removed.
- **Your own earlier changes stay quiet.** A protected file you changed before the command causes no message, committed or not.
- **Of the hook settings, only the hooks count.** Claude Code writes to those files itself when you allow a command for good, and that causes no message.

Each shell command takes a fraction of a second longer, since the guard runs once before it and once after.

These changes reach you later or not at all:

- **A command you cancel, or one that goes on in the background.** The message comes with the next shell command. It may then also name a change you made or approved yourself in the meantime.
- **A program the command leaves running behind it.** A change it makes later may go unnoticed.
- **A command that switches the hooks off and then goes on for some seconds.** Claude Code reads its settings again in the meantime, so the guard is not started a second time and nothing is compared.
- **A file in another git worktree.** Only the project your session is in is compared.
- **A file you opened to agents.** With an exception, or with the decision allow, an agent may change it freely, so there is nothing to tell.

This has been tried in Claude Code. Cursor describes the same hooks for its shell tool, but nobody has tried them there, and only the agent would get the message.

## Holding the files against a shell command

The guard tells you about a change after it happened. To stop it from happening, use the sandbox of Claude Code. It is off until you turn it on, and it holds for every program a command starts. The settings go in .claude/settings.json:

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
- **Moving a whole package still works.** The rulebook travels with its folder, and the sandbox does not object to that. The message above is how you hear about it.
- **It limits more than these files.** Network access is restricted too, so read [its own guide](https://code.claude.com/docs/en/sandboxing) before you turn it on.

## When a rulebook cannot be read

One rulebook with a mistake in it stops the whole check, because rules that did not load cannot judge anything. The cause is usually small: a typo, an import that points nowhere, or a new package folder with no rulebook yet.

Ordinary edits go through while that lasts, and the guard says so on each one. The agent gets the notice, and Claude Code shows it to you as well. Under Cursor only the agent gets it.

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

## Why the guard runs before and after

The guard has to know what the file would look like after the edit. A find and replace is something it can reproduce exactly, so edits of that kind are checked before the write and refused. An edit such as "replace this function's body" depends on the language server's idea of where the function ends. Those are checked immediately after the write and come back as a correction. The guard never guesses at how another tool's edits work.

A protected file is the exception, because whether it may change does not depend on the result. Any edit that reaches the first hook is stopped there. That includes a replacement by regular expression, which for every other file is checked after the write.

The second hook speaks up once such an edit is written, because it cannot see whether you approved it. This is what the agent reads:

```
Nothing is broken, but this is worth knowing before you go on.

no-edit-changes-the-rules-themselves  CLAUDE.md
  This file is protected, and the edit to it is already written.

  Do this:
  - If the user approved this edit, go on.
  - If nobody was asked, tell the user what changed and let them decide whether it stays.
  - Leave the edit in place until they have decided.
```

A shell command needs both hooks. The first notes how the protected files stand, and the second compares. Claude Code reports a command that ends with an error as an event of its own, so the settings name that event too.

Delegated tools do not run here. A runner hands a job to another tool you already use, and starting a whole-repo lint on every edit would cost far more than it catches.

## What the guard keeps between edits

The guard checks the whole project on every edit, so reading each file again would cost every edit the same parse. What it learns from a file is kept in a `.trueup-cache` folder at the project root and reused while the file's text is unchanged. The full check writes and reads the same folder, so a run in your gate keeps the guard's next edit quick.

The folder carries its own ignore file, so git never shows it. Deleting it is always safe. The next run parses every file once and writes it again.

## A session that changes folders

An agent moves around while it works, and the hook starts in whatever folder the session is in. The rules do not move with it. An edit is judged by the root rulebook of the project that holds the file, whether the session is at the root, inside a package or somewhere else entirely.

That holds for a session you open inside a package too. The guard finds the root above it, so the package's own rulebook never stands in for the one that lists your protected files.

The full check finds its rulebook the same way. Started inside a package, it checks the whole project and not that package alone.

## Edits in another worktree

A git worktree is a second checkout of the same repository in a directory of its own, often used so that several agents can work side by side. An edit to a file in one is judged by that worktree's own rulebook and baseline. Those are the ones its own check reads before the work lands, so the guard and that check agree.

A worktree may also sit in a folder inside the project. The project's full check passes over it, because the worktree has a check of its own. A git submodule is read like any other folder, since its code is part of the project.

Write and Edit need nothing extra. They name the file by its full path, and the guard asks git which worktree holds it, following a link to that directory if the path goes through one.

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
