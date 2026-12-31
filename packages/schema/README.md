# trueup schema

This package describes the format of two files of [trueup](https://www.npmjs.com/package/@vismek-solutions/trueup). An intent file keeps what a feature promises, and `trueup.yaml` holds the config of a project. Use the package when your own program reads these files. To check your promises, install `trueup-intents` instead, which brings this package along.

## Reading an intent file

You hand over the name and the text of the file, because the package reads nothing from the disk itself:

```ts
import { parseIntent } from "@vismek-solutions/trueup-schema";

const parsed = parseIntent(".intents/checkout.yaml", text);
```

The answer has one of three kinds:

- **valid** holds the intent. Look at its list `unfit` too, which names what trueup still refuses, such as a sentence that is too long.
- **invalid** holds the problems that make the file unreadable.
- **newer** holds the format the file is written in, and under `reads` the newest one this version knows. Tell your users what to update.

Each problem names the file, says what is wrong and tells how to fix it. Under `line` it gives the line, counted from 1. The number is left out when no single line holds the problem, such as a key that is missing at the top of the file. The problems under `unfit` have no line either, and they name the claim instead.

The list of terms has a reader of its own, called parseTerms. It takes the text of `terms.yaml`.

## Reading a config

A project has one `trueup.yaml` in its main folder, and in a monorepo each package can have its own. The two take different keys, so each has its reader:

```ts
import { CONFIG_FORMAT } from "@vismek-solutions/trueup-schema";

const root = CONFIG_FORMAT.parseRoot("trueup.yaml", rootText);
const member = CONFIG_FORMAT.parseMember("packages/lib/trueup.yaml", memberText);
```

The answer has the same three kinds, and a valid one holds the settings under `config`. They come as they are written, without the format. The reader does not look for the rules and linters that the file names, and it runs none of them.

The guide explains [every key of the config](https://vismek-solutions.github.io/trueup/reference/config/).

## Checking a file without this code

These JSON Schemas ship with the package, for editors and for programs in other languages:

- `intent.schema.json` describes an intent file. The guide shows [how to connect it to your editor](https://vismek-solutions.github.io/trueup/checks/intents/#getting-help-from-your-editor).
- `config.schema.json` describes the `trueup.yaml` in the main folder. The guide shows [how to connect both config schemas](https://vismek-solutions.github.io/trueup/reference/config/#getting-help-from-your-editor).
- `member.schema.json` describes the one of a package. It refers to `config.schema.json`, so load both.

A few rules for intent files need the code above, because a schema cannot express them:

- Two claims in one file have different ids.
- In a list of several covered paths, none starts with an exclamation mark, unless a round bracket follows it.

## The number of the format

Both files may give their format as a number under the key `format`. A file without the key is read as format 1. When the number is higher, the reader looks at none of the other keys, because they may mean something new there.

You can update trueup without touching your files. Three rules keep it that way:

- **A new version reads every older format.** Your program gets the same shape of answer, whichever format the file is written in.
- **trueup never changes the format of a file unasked.** You raise the number yourself, when you want something that only the newer format has. Update trueup for the whole team first, because an older version cannot read the file after that.
- **A format is dropped only after a warning.** Earlier releases tell you about it, so you have time to move your files.

The list of terms has no number, because every key in it is a word.
