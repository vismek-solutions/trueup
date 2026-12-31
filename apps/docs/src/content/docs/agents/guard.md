---
title: Stopping an edit before it lands
description: A check that reads a proposed edit, works out what it would do, and can turn it down.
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

To see that it works, ask the agent for an import your rules forbid. The refusal comes back to the agent as its tool result, and the agent corrects the edit inside the same turn:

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

The entries for shell commands are there for one reason: they notice when a command [changes your rulebook](/agents/protection/#when-a-shell-command-changes-a-rulebook).

If you set a review budget, the guard can also tell the agent [when a change grows too large](/checks/#how-big-a-change-can-be-reviewed). That needs a longer matcher under PostToolUse.

To stay quick, the guard keeps what it has read in a .trueup-cache folder at the project root. Git never shows that folder, and deleting it is always safe.

### If you use Serena

[Serena](https://github.com/oraios/serena) is an MCP server that edits code through a language server. Its tools need a longer matcher before the write, and one more entry after it. The other entries stay as they are.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit|Bash|PowerShell|mcp__serena__(replace_content|replace_symbol_body|replace_in_files|insert_after_symbol|insert_before_symbol|rename_symbol|safe_delete_symbol)",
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

The word serena in both matchers is the name of your server. If yours has another name, change it there, or the guard never sees its edits.

An edit such as "replace this function's body" can only be checked after the write, because Serena decides where the function ends. The agent then gets a correction instead of a refusal.

For [your rulebook and other protected files](/agents/protection/) the guard does not need the result, so it asks you before the write. That includes a replacement across many files, when one of the files is protected. Only a rename in another file passes without a question when it updates an import in your rulebook. The rules mean the same after it.

After a replacement across many files, the guard compares the protected files with how they were before it. If one changed and nobody asked you about it, you and the agent both get a message that names the file.

One case needs care: a second Serena server that works in another git worktree. It names files relative to its own folder, and the guard cannot see which folder that is. Give that server hooks of its own, in the file of the subagent that uses it. Name the server in both matchers, and start the command in the worktree:

```sh
cd /work/slots/1 && npx trueup guard
```

Do not name such a server in the project's own hooks. They start in the main checkout, so they would judge the wrong file.

### If you use Cursor

Cursor runs the hooks in .claude/settings.json too. Keep the entries in that one file, because a copy in .cursor/hooks.json runs the guard a second time on every edit.

The setting that allows this is on by default. It is called "Include Third-Party Plugins, Skills, and Other Configs", and it stands under Agents, in the section Third-Party Imports.

What differs from Claude Code:

- **A question to you becomes a refusal.** Cursor lets a write through when a hook asks for approval, so the guard refuses there instead.
- **Notices reach only the agent.** Claude Code shows them to you as well.
- **Messages about shell commands are untested.** Cursor describes the same hooks for its shell tool, but nobody has tried them there.

## What blocks and what does not

Only findings on the file being written can block it. If a violation somewhere else were enough, no edit in an existing codebase would ever land.

The guard judges the whole file as it would be after the edit. So a finding that was in the file before blocks the edit too, and the refusal says that it is not new. Fix it in the same edit or in one before it.

An edit is also refused when it leaves the file broken, such as an opening bracket whose closing one comes with the next edit. Send both halves as one edit.

These edits go through:

- **An edit that leaves a recorded problem where it was.** The [baseline](/agents/baseline/) lists the problems you have agreed to live with for now.
- **An edit that causes a finding in another file.** The agent gets [a note about it](#when-an-edit-causes-a-finding-in-another-file) when the check counts who reads a file, or when zones form a cycle.
- **An edit that only your linter would object to.** Tools that trueup starts for you run in the full check, not on every edit.
- **Every edit while a rulebook or the baseline cannot be read.** A notice on each one names the mistake. If the rulebook at the root is the broken one, your protected files are open as well. They stay held when it is a trueup.yaml in a [newer format](/reference/config/#the-number-of-the-format) than your trueup reads.
- **An edit the guard cannot make sense of.** That is an edit it cannot read, a missing config, or a file type you do not analyse.

Run the full check before calling the work done, because it reports the rest. A file type you do not analyse is judged by neither.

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

The edit still lands, because the next one often settles the finding. A move passes through such a state, and so does shared code whose second reader is not written yet.

No note does not mean that nothing else broke. When an edit renames an export, the files that still import the old name break, and only the full check says so.

### Claims that can wait for the full check

Some findings are true while work is in flight and gone once it is finished. A file can import one that is written next. Refusing that edit forces an order on the agent that the work itself does not need.

You can name the claims that may wait, and the guard lets them through.

```yaml
deferAtWrite: [every-import-resolves, every-imported-name-is-exported]
```

The full check still reports them, so the work cannot be called done while one is left. While an import does not resolve, the boundary rules have nothing to judge in it, so they also speak up only later.

More checks depend on the order of the edits. Three of them count who reads a file, and one order suits all three: write the shared code before any file uses it. Then write the files that use it. The first of them may bring [a note](#when-an-edit-causes-a-finding-in-another-file), and none is refused.

In another order, this is what each check refuses:

- **The [colocation check](/checks/placement/#colocation-code-with-only-one-customer)** refuses an edit of shared code while it has one reader. Write the second reader first, then repeat the edit. The refusal says so too.
- **The [check on exports for tests](/checks/placement/#exports-that-exist-only-for-a-test)** refuses an edit of code that only its test imports so far. Write the code that calls it first.
- **The [check for a file serving two audiences](/checks/placement/#one-file-answering-to-two-audiences)** refuses an edit of a shared file while its exports have separate readers. If another file will read both, write that one first. The refusal says so too.
- **The [duplication check](/checks/duplication/#the-order-when-the-guard-is-installed)** refuses a copy in a file that exists already, while the old one still stands.

Any of them can wait as well:

```yaml
deferAtWrite:
  - no-value-is-declared-away-from-its-only-consumer
  - no-export-exists-only-for-a-test
  - no-file-serves-two-readerships
  - no-declaration-is-written-twice
```

The price of waiting is that the agent learns of a real copy, or of code in the wrong place, only from the full check.
