import {
  amount,
  chosenBy,
  distinctBy,
  either,
  fields,
  flag,
  type Held,
  listOf,
  mapOf,
  oneOf,
  text,
  textLike,
} from "./shape.ts";

const texts = listOf(text);
const severity = oneOf("error", "warning");

const rulePath = textLike(
  "the path of a rule",
  "write a file of this repository, as in ./rules/no-raw-sql.ts, or a path in a package, as in @acme/rules/no-raw-sql",
  /^(?:\.[^\\#]*|[^\s./\\#:][^/\\#:]*(?:\/(?!\.{1,2}(?:\/|$))[^/\\#:]+)*)$/,
);

const packageVersion = textLike(
  "a version in quotes",
  'write the version or a range of versions in quotes, as in "2.1.0" or "^2.1.0"',
  /\S/,
);

const zone = fields({
  named: "a zone",
  needed: { name: text, patterns: texts },
  extra: { description: text, role: oneOf("wiring", "tests", "api"), shared: flag },
});

const boundary = fields({
  named: "a boundary rule",
  needed: { from: text, allow: texts },
  extra: { anchor: oneOf("declaring-file", "imported-module"), ignoreTypeOnly: flag },
});

const seam = fields({
  named: "a seam rule",
  needed: { generic: text, domain: texts },
  extra: { allow: texts, minLiteralLength: amount },
});

const sharedSibling = fields({ named: "a shared sibling", needed: { shared: text, allow: texts }, extra: {} });

const isolation = fields({
  named: "an isolation rule",
  needed: { siblings: text },
  extra: { except: listOf(either(text, sharedSibling)), wiring: texts },
});

const rule = fields({ named: "a rule", needed: { use: rulePath }, extra: {} });

const wordSwap = fields({ named: "a word swap", needed: { word: text, instead: text }, extra: {} });

const textSettings = fields({
  named: "the text settings",
  needed: { files: texts },
  extra: {
    comments: flag,
    strings: texts,
    marks: texts,
    words: listOf(wordSwap),
    maxSentenceWords: amount,
    maxParagraphSentences: amount,
    maxInlineCodeWords: amount,
    links: flag,
    maxSectionWordsWithoutExample: amount,
  },
});

const reviewBudget = fields({
  named: "the review budget",
  needed: { additions: amount, deletions: amount },
  extra: { severity, nearing: amount, base: text, except: texts },
});

const protection = fields({
  named: "the protect setting",
  needed: {},
  extra: { paths: texts, except: texts, decision: oneOf("allow", "ask", "deny") },
});

const fallowDuplication = fields({
  named: "the duplication settings of fallow",
  needed: {},
  extra: { mode: oneOf("strict", "mild", "weak", "semantic"), minLines: amount, minTokens: amount },
});

const linterPaths = listOf(
  textLike(
    "a path for a linter",
    "write a path that does not start with a hyphen, as in ./-old, since a linter reads a hyphen as an option",
    /^(?!-)[\s\S]*\S/,
  ),
);

const runner = chosenBy("use", {
  biome: fields({
    named: "the runner biome",
    needed: { use: oneOf("biome") },
    extra: { command: texts, paths: linterPaths, maxDiagnostics: amount, write: flag },
  }),
  oxlint: fields({
    named: "the runner oxlint",
    needed: { use: oneOf("oxlint") },
    extra: { command: texts, paths: linterPaths, categories: texts, write: flag },
  }),
  eslint: fields({
    named: "the runner eslint",
    needed: { use: oneOf("eslint") },
    extra: { command: texts, patterns: linterPaths, reportSuppressed: flag, write: flag },
  }),
  fallow: fields({
    named: "the runner fallow",
    needed: { use: oneOf("fallow") },
    extra: { command: texts, categories: texts, duplication: fallowDuplication, severity },
  }),
});

const zones = { zones: distinctBy("name", listOf(zone)) };

const everywhere = {
  boundaries: listOf(boundary),
  seams: listOf(seam),
  isolate: listOf(isolation),
  rules: listOf(rule),
  maxFilesPerDirectory: amount,
};

const rootOnly = {
  assets: texts,
  colocation: flag,
  command: text,
  deferAtWrite: texts,
  duplication: amount,
  extensions: texts,
  externals: texts,
  ignoreDirectories: texts,
  include: texts,
  memberNames: mapOf(text),
  members: texts,
  protect: either(texts, protection),
  readerships: flag,
  reviewable: reviewBudget,
  rulePackages: mapOf(packageVersion),
  runners: listOf(runner),
  testInternals: flag,
  text: textSettings,
};

const zoneGrant = fields({
  named: "a package opened to some zones",
  needed: { package: text, for: texts },
  extra: {},
});

const memberOnly = { allow: listOf(either(text, zoneGrant)), doorsFromExports: flag };

const movedTo = (place: string, keys: object): Readonly<Record<string, string>> =>
  Object.fromEntries(Object.keys(keys).map((key) => [key, `move it to ${place}`]));

export const ROOT = fields({
  named: "the main configuration",
  needed: {},
  extra: { ...zones, ...everywhere, ...rootOnly },
  elsewhere: movedTo("the trueup.yaml of the package it is about", memberOnly),
});

export const MEMBER = fields({
  named: "the configuration of a package",
  needed: zones,
  extra: { ...everywhere, ...memberOnly },
  elsewhere: movedTo("the trueup.yaml in the main folder", rootOnly),
});

export type WrittenRoot = Held<typeof ROOT>;
export type WrittenMember = Held<typeof MEMBER>;
