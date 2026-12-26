---
title: Compared to fallow
description: Where the two tools overlap, where they do not, and what to do when you run both.
---

:::note
You do not need fallow to use trueup, and nothing on this page is setup. Read it if you already run fallow, or if you want to know why the two overlap.
:::

[fallow](https://docs.fallow.tools) is a codebase analyzer. It covers dead code, duplication, complexity and architecture boundaries, and it is also the tool trueup hands most of its ordinary analysis to.

## Running both

Neither tool needs the other turned off. [A runner](/integrations/linters/) starts fallow for you and puts its findings into the same report.

Declare your [zones](/concepts/zones/) in trueup only. fallow does its other work without them, and nothing keeps two lists in sync. If you do keep both, let trueup's config be the source of truth. fallow's zones carry no roles, its config inheritance replaces arrays instead of merging them, and a package cannot contribute zones upward.

## The overlap is the vocabulary, not the analysis

Both tools describe a project as named zones of file globs, first match wins, and both check that every file lands in one. Both have rules about which zone may reach which. Written down, the two configs look alike.

They part company on what a rule attaches to. In fallow a violation is a pair of files and the import text between them. In trueup the rule follows the re-exports and sits on [the declaring file](/concepts/boundaries/#why-barrels-break-other-tools), the one where the thing is actually written.

## What only trueup does

| | |
|---|---|
| Rules anchored on the declaring file | a rule reaches through the barrel to the symbol |
| Imports checked by name | a named export that does not exist, and a name two `export *` barrels both supply |
| Zone roles | `wiring`, `tests` and `api` change what a rule counts as a consumer |
| Placement rules | where a file should live, given who uses it |
| Zone-level cycles | one finding per tangle, at zone granularity, with no rule written |
| Sibling isolation by pattern | one rule keeps `routes/*` apart without naming the routes |
| Seams | a generic zone naming a domain concept, with the vocabulary derived from your zones |
| Duplicate declarations | a declaration compared with its name stripped, at a size a clone detector cannot use |
| Rules you write yourself | a TypeScript function over the resolved graph |
| A write-time guard | judges a proposed edit before it reaches disk, and denies it |
| Per-package rulebooks | each member declares its own zones and what it may reach, composed at load |

## What only fallow does

- **Dead code.** It finds unused files, exports, types, enum and class members, and checks dependency hygiene.
- **Clone detection**, in four modes.
- **Complexity, churn and ownership.**
- **A security catalogue.**
- **Framework awareness.** A large plugin set is how it knows an unused Vue prop or a Svelte event.
- **Semantic function similarity**, through a locally run model.
- **Runtime coverage.**
- **Boundary presets.** They are called layered, hexagonal, feature-sliced and bulletproof. In trueup you write the zones yourself.
- **An MCP server and a language server.**

None of that is reimplemented here. The runner brings in the dead code findings, and the clones if you ask for them. For the rest, run fallow yourself.

### Two off switches that do not exist here

**Suppression comments.** fallow can silence a finding with a comment in the code. Here [the baseline](/agents/baseline/#why-there-are-no-suppression-comments) is the only way to accept one.

**Severities on completeness checks.** In fallow every built-in rule takes error, warn or off, unresolved imports included. Set that one to off and every other analysis keeps running on a graph with holes in it, and keeps reporting clean. Here an import that does not resolve is always an error. So is a run that matches no files, and a pattern that matches nothing.
