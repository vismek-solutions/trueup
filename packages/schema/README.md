# trueup schema

This package describes the format of an intent file, in which [trueup](https://www.npmjs.com/package/@vismek-solutions/trueup) keeps what a feature promises. Use it when your own program reads these files. To check your promises, install `trueup-intents` instead, which brings this package along.

## Reading a file

You hand over the name and the text of the file, because the package reads nothing from the disk itself:

```ts
import { parseIntent } from "@vismek-solutions/trueup-schema";

const parsed = parseIntent(".intents/checkout.yaml", text);
```

The answer has one of three kinds:

- **valid** holds the intent. Look at its list `unfit` too, which names what trueup still refuses, such as a sentence that is too long.
- **invalid** holds the problems that make the file unreadable.
- **newer** holds the format the file is written in, and under `reads` the newest one this version knows. Tell your users what to update.

Each problem names the file, says what is wrong and tells how to fix it.

The list of terms has a reader of its own, called parseTerms. It takes the text of `terms.yaml`.

## Checking a file without this code

The JSON Schema `intent.schema.json` ships with the package, for editors and for programs in other languages. The guide shows [how to connect it to your editor](https://vismek-solutions.github.io/trueup/checks/intents/#getting-help-from-your-editor).

A few rules need the code above, because a schema cannot express them:

- Two claims in one file have different ids.
- In a list of several covered paths, none starts with an exclamation mark, unless a round bracket follows it.

## The number of the format

A file may give its format as a number under the key `format`. A file without the key is read as format 1. When the number is higher, parseIntent reads none of the other keys, because they may mean something new there.

You can update trueup without touching your files. Three rules keep it that way:

- **A new version reads every older format.** Your program gets the same shape of answer, whichever format the file is written in.
- **trueup never changes the format of a file unasked.** You raise the number yourself, when you want something that only the newer format has. Update trueup for the whole team first, because an older version cannot read the file after that.
- **A format is dropped only after a warning.** Earlier releases tell you about it, so you have time to move your files.

The list of terms has no number, because every key in it is a word.
