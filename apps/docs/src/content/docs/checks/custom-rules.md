---
title: Rules you write yourself
description: Anything the config does not cover, written as a plain TypeScript function over your project.
claims:
  - every-rule-package-has-the-agreed-version#one-version-of-a-rule-package-for-everybody
---

Some rules fit only your project: a naming convention, a package that one place alone may import, an entry point everything goes through. You write such a rule as a TypeScript function over the project.

It goes in the rules key of your config. This one says that the domain is entered through its index file:

```ts
import { defineConfig, defineRule } from "@vismek-solutions/trueup";

export default defineConfig({
  zones: [
    { name: "domain", patterns: ["src/domain/**"] },
    { name: "app", patterns: ["src/**"] },
  ],
  rules: [
    defineRule("domain-is-entered-through-its-index", (project) =>
      project
        .reaches({ declaredZone: "domain" })
        .filter((edge) => edge.fromZone !== "domain" && !edge.via.endsWith("domain/index.ts"))
        .map((edge) => ({
          message: `reaches ${edge.imported} without going through the index`,
          file: edge.from,
          at: edge.at,
        })),
    ),
  ],
});
```

A rule returns a list of issues, and an empty list means it passed. Only the message is required. Add file and at to show where the problem is. An issue counts as an error unless you set its severity to warning.

## Rules in a YAML config

A [trueup.yaml](/reference/config/#the-config-as-yaml) holds no code, so it names each rule by its path:

```yaml
rules:
  - use: ./rules/prices-in-cents.ts
  - use: "@acme/trueup-rules/no-raw-sql"
```

The first entry is a file of your repository. Its path starts with a dot and counts from the folder of the trueup.yaml. The file exports one rule, under any name:

```ts
// rules/prices-in-cents.ts
import { defineRule } from "@vismek-solutions/trueup";

export const pricesInCents = defineRule(
  "prices-are-whole-cents",
  (project) =>
    project
      .filesIn("domain")
      .filter((file) => project.sourceOf(file)?.includes("parseFloat") === true)
      .map((file) => ({ message: "reads a price as a decimal number", file })),
  "A decimal number cannot hold every price exactly. Keep prices as whole cents.",
);
```

- **Each rule has a file of its own.** A file that exports two rules is refused, and so is one without any.
- **The file lies inside your project.** A path that leads out of the folder of your main config is refused, and nothing there runs. A package of a workspace may name a rule in the main folder.
- **The file needs [a zone](/concepts/zones/).** It is code of your project like any other.
- **An agent has to ask you before it changes the file.** [The guard protects it](/agents/protection/#the-rulebook-goes-through-you) as it protects the config. That includes the files it imports by their path.

### Rules from a package

The second entry above is a rule from an installed package, public or private. The path after the package name is one that the package lists in its exports. Write the entry in quotes, because it starts with an `@`.

To share your own rules this way, build them to JavaScript as ES modules. Node does not run TypeScript from an installed package.

### One version of a rule package for everybody

A new version of such a package can bring stricter rules, or looser ones. You can write down the version your project agreed on:

```yaml
rulePackages:
  "@acme/trueup-rules": 2.1.0
```

When another version is installed, the run fails and names both:

```
every-rule-package-has-the-agreed-version   1 error
    trueup.yaml  asks for @acme/trueup-rules 2.1.0, but 2.4.0 is installed
```

Install the version named there. Or raise the number, once you have read what the new rules changed.

- **It only compares.** npm still installs the package, as your package.json asks.
- **A range works too**, such as `^2.1.0`. Put a short version such as "2.1" in quotes, or YAML reads it as a number.
- **It belongs in the trueup.yaml at the root.** In [a workspace](/concepts/monorepos/), it holds for every package that names its rules in a trueup.yaml.

## What an import gives you

There are two lists to ask for, and each answers its own question:

| what you ask for | what comes back | the question it answers |
|---|---|---|
| `imports()` | every import that brings a name or a module in to be used | who uses this? |
| `reaches()` | the same, and also every re-export and every import that only runs a file | what does this file touch? |

Take the second one for a rule about which files may depend on which. A file that only passes a name on uses nothing, so the first list leaves it out.

With no argument, each returns the whole project. You can narrow either by fromZone, declaredZone or kind.

Two fields of an entry are easy to mix up. The field via is the file the import named, which is often a [barrel](/concepts/boundaries/#why-barrels-break-other-tools). The field declaredIn is the file where the thing is really written.

A rule can also read the text of a file. Ask the project for it with sourceOf, and never read the disk yourself. While [the guard](/agents/guard/) checks an edit, the file on disk still holds the old text, so the rule would answer for the wrong version.

### The fields of an import

| field | |
|---|---|
| `form` | `"import"`, `"re-export"`, or `"bare"` for an import that only runs a file |
| `from` | the importing file |
| `fromZone` | its zone |
| `specifier` | the text as written in the import |
| `via` | the file that specifier resolved to, the barrel if there is one |
| `viaZone` | that file's zone |
| `imported` | the exported name asked for |
| `local` | the name it was bound to, empty where nothing was bound |
| `symbol` | the declared name, where the target is a single symbol |
| `declaredIn` | the file that actually declares it, after re-exports |
| `declaredZone` | that file's zone |
| `kind` | `"value"` or `"type"` |
| `at` | character offset of the binding in the file, for the caret |
| `target` | what the import landed on: a symbol, a whole namespace, something external, a Node builtin, a name the module does not export, or two candidates it could not choose between |

### What else you can ask the project for

| what you ask for | what comes back |
|---|---|
| `root` | the project root, as an absolute path |
| `files` | every file the run read |
| `assets` | every file read as text alone, never parsed, such as a stylesheet |
| `zoneNames` | every zone name, in the order you declared them |
| `zoneOf(file)` | the zone that file landed in, or nothing if no zone claimed it |
| `roleOf(zone)` | the role that zone was given, or nothing if it has none |
| `filesIn(zone)` | the files in one zone |
| `exportsOf(file)` | the names a file exports |
| `relative(file)` | that path relative to the project root, which is what you want in a message |
| `sourceOf(file)` | the text of a file, or nothing if the run never read it |
| `declarationsIn(file)` | each declaration in a file, with its name, its text, and where it starts and ends |
| `mentionsIn(file)` | every identifier and every string literal in a file, each with its position |
| `commentsIn(file)` | every comment in a file, with its text and where it starts and ends |
| `proseIn(file)` | every string in a file, with the ones joined from parts in a list of their own |
| `referencesIn(file)` | for each declaration in a file, which of the file's other declarations it mentions |
| `reachedWithin(file, names)` | the file's other declarations that the named ones need, directly or through each other |
| `importsWithin(file, names)` | the imports used inside the named declarations of a file |
| `vocabularyOf(zones)` | the names those zones export, and the string values their files contain |

### Files that are read but never parsed

A rule sometimes needs a file that is not code. A stylesheet is the usual case, because your components depend on its classes and no import shows it.

Name those files and the run reads them as text:

```ts
assets: ["**/*.css"]
```

They need no zone, and they are not in the list of files. You can [leave a folder out](/checks/prose/#leaving-a-folder-out) the same way as for prose.

This rule reads all of them:

```ts
defineRule(
  "no-stylesheet-forces-a-declaration",
  (project) =>
    project.assets
      .filter((sheet) => project.sourceOf(sheet)?.includes("!important") === true)
      .map((sheet) => ({ message: "forces a declaration", file: sheet })),
  "A forced declaration wins by weight rather than by position, so the next rule written for that element does nothing. Take the force off, and give the element a class of its own where it genuinely needs to win.",
)
```

The run then says so:

```
no-stylesheet-forces-a-declaration          1 error
    src/card.css  forces a declaration
```

## Give the rule a remedy

A third argument says what a violation means and how to fix it. Whoever hits the rule reads that instead of guessing.

```ts
defineRule(
  "domain-is-entered-through-its-index",
  (project) => /* the same function as above */,
  "Something reached past the domain's index into a file behind it, which fixes that file's path and name for every caller. Export what the caller needs from the index and import it from there.",
)
```

A rule can also find more than one kind of problem. Then pass a function in place of the text. It receives the issues the rule returned and gives back the text that fits them.
