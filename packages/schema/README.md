# trueup schema

This package describes the format of an intent file, in which [trueup](https://www.npmjs.com/package/@vismek-solutions/trueup) keeps what a feature promises. Use it when your own program reads these files. To check your promises, install `trueup-intents` instead, which brings this package along.

## Reading a file

You hand over the name and the text of the file, because the package reads nothing from the disk itself:

```ts
import { parseIntent, unfitIn } from "@vismek-solutions/trueup-schema";

const parsed = parseIntent(".intents/checkout.yaml", text);
const problems = parsed.kind === "invalid" ? parsed.problems : unfitIn(parsed.intent);
```

- **parseIntent** answers with the intent, or with every problem that makes the file unreadable.
- **unfitIn** lists what is wrong with an intent that could be read, such as a sentence that is too long.
- **parseTerms** reads the list of terms, which is the file `terms.yaml`.

Each problem names the file, says what is wrong and tells how to fix it.

## Checking a file without this code

The JSON Schema `intent.schema.json` ships with the package, for editors and for programs in other languages. The guide shows [how to connect it to your editor](https://vismek-solutions.github.io/trueup/checks/intents/#getting-help-from-your-editor).

A few rules need the code above, because a schema cannot express them:

- Two claims in one file have different ids.
- In a list of several covered paths, none starts with an exclamation mark, unless a round bracket follows it.

## The number of the format

A file may give its format as a number under the key `format`. A file without the key is read as format 1. When the number is higher, parseIntent reports only that trueup needs an update. The other keys may mean something new there.

The list of terms has no number, because every key in it is a word.
