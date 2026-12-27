---
title: Reading a report
description: How to read what trueup prints, and the other ways it can print it.
---

Every run prints a list of claims. A claim is one sentence trueup believes about your project, and a run either proves it or shows you the places where it is not true.

Here is a run where one claim did not hold.

```
coverage  898 files · 7524 edges · 5816 symbol · 4 namespace · 1663 external · 41 builtin · 0 unresolved
zones     spec 274 · domain 39 · engine 102 · app 483 · 0 unclassified

the-analysis-reached-files                  ok
every-import-resolves                       ok
every-imported-name-is-exported             ok
every-imported-name-is-unambiguous          ok
every-file-belongs-to-a-zone                ok
every-zone-has-a-file                       ok
every-zone-pattern-matches-a-file           ok
every-rule-names-a-declared-zone            ok
every-import-respects-its-zone-boundary     1 error
    src/engine/table.ts:14:9  is engine and may not reach domain: Warrant from src/domain/warrant.ts through src/shared/index.ts
    ────────
    Code in one zone reached a symbol declared in a zone it may not reach.

    Do this:
    - Move the code to a zone that may reach the target.
    - Or move what the caller needs to a zone the caller may reach.
    - Run `trueup explain <file>` to see what a file may reach.

    Not the fix: widening the rule so the edge becomes legal.

no-zones-form-a-cycle                       ok

10 claims · 1 error · 0 warnings
```

## What to look at first

The first two lines show what the run checked. Two things there are worth a look:

- **The file count should look like your project.** If it is far too small, the run is checking less than you think.
- **The unresolved count should be zero.** No rule can judge an import that leads nowhere.

Each line after that is one claim. When it does not hold, the places stand under it, and then what the violation means and what to do about it.

### What counts as an edge

An edge is one name that one file imports or passes on. So each of these lines is two edges rather than one:

```ts
import { a, b } from "./x"
export { a, b } from "./x"
```

A statement that names nothing inside a module is one edge onto the module itself:

```ts
import * as x from "./x"
import "./x"
export * from "./x"
await import("./x")
import x = require("./x")
const x = require("./x")
```

A type can name its module right where it is used. That is one edge as well, onto the name behind the module:

```ts
type Total = import("./price").Price
```

A specifier the program builds as it runs names no file, so nothing about it can be checked.

The first line of the report counts the edges by what they reach:

| | |
|---|---|
| `symbol` | a name declared in a file the run read |
| `namespace` | a whole module, where the statement named nothing inside it |
| `external` | anything outside your source: a package, a stylesheet, an image |
| `builtin` | a `node:` module |

These cases stand outside that table:

- **An import that leads nowhere is no edge.** It is counted as `unresolved` instead.
- **A plain call to `require` that leads nowhere is left out.** Code often loads a package this way when it may not be installed, so the report does not mention it.
- **A name that the module does not export, or that two modules supply, is an edge without a kind.** The run reports it as an error. The kinds then add up to less than the number of edges.

### How long a run takes

The time grows with the number of files, and the linters that trueup starts for you add their own. What trueup learned from a file is [kept between runs](/agents/guard/#what-the-guard-keeps-between-edits), so a file is parsed again only after it changed.

## Exit codes

| code | meaning |
|---|---|
| `0` | clean |
| `1` | errors |
| `2` | the baseline holds entries nothing reports any more |
| `3` | no rulebook found |
| `4` | an argument it does not know |
| `5` | the rulebook or the baseline would not load |

## Other ways to print it

Each of these prints the findings of the same run in another form, and the exit codes stay the same. Ask for one of them at a time.

### When you only want the failures

```sh
npx trueup --dots
```

One character per claim and the counts, then nothing else unless something failed. That suits an agent that checks after every change it makes.

```
<marks>...........</marks>
<coverage>3 files, 0 edges, 0 unresolved</coverage>

<summary>11 claims, 0 errors, 0 warnings</summary>
```

| | |
|---|---|
| `.` | a claim that holds |
| `!` | a claim with warnings only, such as findings in [the baseline](/agents/baseline/) |
| `E` | a claim with errors |

Only the claims with errors are explained, and only their errors. Warnings stay in the tally.

```
<marks>....!...E..</marks>
<coverage>5 files, 2 edges, 0 unresolved</coverage>
<baseline>2 known, 0 stale</baseline>

<claim name="every-import-respects-its-zone-boundary" errors="1">
<findings>
* src/engine/table.ts:1:10 is engine and may not reach domain: Warrant from src/domain/warrant.ts
</findings>
<guidance>
Code in one zone reached a symbol declared in a zone it may not reach. …
</guidance>
</claim>

<summary>11 claims, 1 error, 2 warnings</summary>
```

### When you want one thing to fix

```sh
npx trueup --next
```

One problem, then stop. Fix what it shows and run it again.

```
<summary>problem 1 of 1, 11 claims, 3 errors, 0 warnings</summary>

<claim name="no-declaration-is-written-twice" errors="3">
<findings>
* src/claims/isolation.ts:3:7 declares posix, which is written the same way in …
* src/guard/protected.ts:3:7 declares posix, which is written the same way in …
* src/zones/assign.ts:3:7 declares toPosix, which is written the same way in …
</findings>
<guidance>
The same declaration is written in more than one file. …
</guidance>
</claim>
```

Findings that share one cause arrive together, because you cannot fix one copy of a duplicated declaration without seeing the others. Everything else is one finding, one problem.

Problems arrive in the order the claims run, so the checks about the analysis itself come first. While an import fails to resolve, every other answer has a hole in it.

Once nothing fails, it goes on to the problems recorded in [the baseline](/agents/baseline/), one at a time. After those it says that nothing is left to fix.

### When something else has to read it

```sh
npx trueup --json
```

The whole report, claims in the order they ran, each with its findings.

```json
{
  "claims": [
    {
      "claim": "every-imported-name-is-unambiguous",
      "guidance": "Two star re-exports supply the same name, so no rule can say where it came from.\n\nDo this:\n- Export it from one place.\n- Or re-export it by name rather than through a star.",
      "findings": [
        {
          "severity": "error",
          "message": "imports price from ../pricing/index.js, which re-exports it from more than one module",
          "file": "/home/you/shop/src/checkout/total.ts",
          "start": 9
        }
      ]
    }
  ],
  "coverage": {
    "files": 5,
    "edges": 4,
    "symbolEdges": 0,
    "externalEdges": 0,
    "builtinEdges": 0,
    "namespaceEdges": 2,
    "unresolvedImports": 0,
    "filesByZone": { "pricing": 3, "checkout": 2 },
    "unclassifiedFiles": 0
  }
}
```

A claim that holds keeps its entry, with an empty list of findings and no guidance. The file path is absolute, and the start is a character offset into that file.

### On a GitLab merge request

```sh
npx trueup --gitlab
```

The same findings in GitLab's Code Quality format, which puts each one on its line in the merge request diff. A red pipeline then says what broke without anyone opening the job log.

```yaml
architecture:
  image: node:24
  script:
    - npm ci
    - npx trueup --gitlab > gl-code-quality-report.json
  artifacts:
    when: always
    reports:
      codequality: gl-code-quality-report.json
```

The part to get right is the line that keeps the artifact on every run. Without it, the artifact is dropped on exactly the runs that had something to say.

Each finding is one entry in that file, with the guidance in its description:

```json
[
  {
    "description": "is web/pages and may not reach lib/domain: isSettled from packages/lib/src/domain/order.ts — Code in one zone reached a symbol declared in a zone it may not reach.\n\nlib has an api zone, so every other package reaches it through lib/api and nowhere else. That closes lib/domain.\n\nDo this:\n- Move the code to a zone that may reach the target. …",
    "check_name": "every-import-respects-its-zone-boundary",
    "fingerprint": "a6336074136ec154dc9fcaa5bf72dacab993d46e2b1fe6d2ad64dd52a09be576",
    "severity": "major",
    "location": { "path": "apps/web/src/cart.ts", "lines": { "begin": 2 } }
  }
]
```

An error is major and a warning is minor. GitLab renders an annotation only on lines the merge request touched, so a finding anywhere else shows in the widget instead. The rest is [the same as on GitHub](#what-the-gitlab-and-github-reports-share).

### On a GitHub pull request

```sh
npx trueup --github
```

The same findings as SARIF, which is the format GitHub code scanning reads. Upload that file and every finding becomes an alert on the line that caused it, in the pull request diff and in the repository's security tab.

```yaml
permissions:
  contents: read
  security-events: write

jobs:
  architecture:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - run: npx trueup --github > trueup.sarif

      - uses: github/codeql-action/upload-sarif@v4
        if: always()
        with:
          sarif_file: trueup.sarif
```

Two lines there matter more than the rest. The write permission is what lets the upload through, and the always condition is what keeps the upload on a run that failed.

A clean run still writes a file, holding a run with no results. Uploading that is how GitHub learns the alerts are gone, so run this on every branch rather than only where you expect a failure.

The upload needs code scanning. A public repository has it, and a private one only if your GitHub plan includes it. Without it the upload step fails, while the check itself still runs and still fails the job.

The rest is [the same as on GitLab](#what-the-gitlab-and-github-reports-share).

### What the GitLab and GitHub reports share

- **A recorded problem ranks lower than a new one.** What [the baseline](/agents/baseline/) already holds arrives as a warning, so it stays visible without competing with what this branch broke.
- **A finding without a file lands on the config it came from.** An empty zone is one, and so is a pattern nothing matches.
- **Reformatting a file does not bring a finding back.** A finding is recognised by its claim, its path and its message, never by its line number.
- **The exit code decides whether the job passes.** Please do not let the widget or the alert list decide it instead.
