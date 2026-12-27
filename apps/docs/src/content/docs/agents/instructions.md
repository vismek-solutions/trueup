---
title: Teaching the agent up front
description: Give your agent the shape of the project before it starts writing.
---

An agent that knows the shape of your project before it writes anything breaks fewer rules. There are two ways to tell it, and one is enough:

- **A hook, if you use Claude Code.** It prints the rules in force at the start of every session, so it always matches your config. [How to set up the hook](#handing-an-agent-the-whole-shape).
- **A paste, for an agent without such a hook.** One command writes a short briefing into the file that agent reads. Replace it when your [zones](/concepts/zones/) change, because it names the ones you had that day.

Both end in the same advice, so an agent that gets both reads it twice.

This is the paste:

```sh
npx trueup agent-instructions >> CLAUDE.md
```

CLAUDE.md is the file in your project root that Claude Code reads at the start of every session. For another agent, put the file that agent reads in its place. The briefing is plain Markdown and fits any of them.

## Handing an agent the whole shape

The hook runs the command that prints everything in force:

```sh
npx trueup activate
```

You get every zone with the number of files in it, the reach each zone has left once all the rules have been combined, and which settings are switched on.

Put it into .claude/settings.json and your agent is handed all of that at the start of every session. If the file already has a hooks key, add this entry to it.

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|clear|compact",
        "hooks": [{ "type": "command", "command": "npx trueup activate" }]
      }
    ]
  }
}
```

### What the pasted block says

The zone list comes from your own config, and the command name from its [command setting](/reference/config/#root-config). So the block names trueup the way your project runs it.

```markdown
## Architecture

This project's structure is enforced. Zones: spec, components, hooks, api, domain, app, server.

- `trueup explain <file> <file>` — run this **before** creating or moving files, naming them all in
  one call. It reports the zone each path falls into, which zones it may reach, and the
  vocabulary it may not name.
- `trueup explain --needs=<file>,<file>` — where a new file may live, given what it must import.
  Add `--read-by=<file>,<file>` with every file that will import it, since the colocation check
  counts the readers. When no zone can hold it, the answer says what to do instead.
- `trueup --dots` — check the whole project. Run it before calling a change done. It prints
  one character per claim and explains only what failed.
- `trueup --next` — the first problem to fix, with its remedy. `--next=<claim>` picks the claim.
- `trueup docs <topic>` — the guide behind a claim, when its printed remedy is not enough.
  Name every topic in one call; a claim name works as a topic. With no topic it lists the pages.
- `trueup intents show` — what each feature promises, when the project has a `.intents` directory.
  Read it before changing a feature, and name the promise in the title of the test that proves it.

Every finding is printed with an explanation of what it means and how to resolve it. Read that
explanation before changing anything.

Fix the code, not the rule. Widening a boundary, adding a word to an allow list, or recording a
violation in the baseline to make a check pass defeats the check. If a rule looks wrong, say so
and leave it failing rather than editing it to be quiet.

A correct fix often makes the count go up, because removing one violation exposes the ones
standing behind it. Those problems were already there. Read the new findings and work through
them rather than reverting a change that was right.
```

### The guides travel with the package

An agent that meets a rule it has not seen before can read the page about it without leaving the terminal. These guides are installed alongside the tool, so they describe the version your project has.

```sh
npx trueup docs
```

That lists every page with one line about each. Name one to read it, or several in one call.

```sh
npx trueup docs seams
```

You get the part everyone needs first. The special cases are listed under it by name, and each name prints in the same way:

```sh
npx trueup docs checks/seams#where-the-vocabulary-comes-from
```

The name of a claim works in the same place and prints the section that explains it. Any other word is looked up in the text of the pages. Where more than one section has it, you get those sections listed rather than a guess.
