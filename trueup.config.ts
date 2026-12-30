import { biomeRunner } from "./packages/trueup/src/adapters/biome-runner.ts";
import { FALLOW_CATEGORIES, fallowRunner } from "./packages/trueup/src/adapters/fallow-runner.ts";
import { IGNORED_DIRECTORIES } from "./packages/trueup/src/adapters/node-files.ts";
import { oxlintRunner } from "./packages/trueup/src/adapters/oxlint-runner.ts";
import { defineConfig } from "./packages/trueup/src/config/model.ts";

const PATHS = [
  "packages/trueup/src",
  "packages/trueup/test",
  "packages/trueup/bin",
  "packages/intents/src",
  "packages/intents/test",
  "packages/schema/src",
  "packages/schema/test",
  "scripts",
];

const PLAINER = [
  { word: "leverage", instead: "use" },
  { word: "utilize", instead: "use" },
  { word: "facilitate", instead: "help" },
  { word: "occludes", instead: "hides" },
  { word: "robust", instead: "solid" },
  { word: "seamless", instead: "smooth" },
  { word: "seamlessly", instead: "smoothly" },
  { word: "powerful", instead: "a plain description of what it does" },
  { word: "comprehensive", instead: "complete" },
  { word: "crucial", instead: "important" },
  { word: "vital", instead: "important" },
  { word: "simply", instead: "nothing, and delete the word" },
  { word: "easily", instead: "nothing, and delete the word" },
  { word: "effortlessly", instead: "nothing, and delete the word" },
  { word: "myriad", instead: "many" },
  { word: "plethora", instead: "many" },
  { word: "streamline", instead: "simplify" },
  { word: "unlock", instead: "a plain verb" },
  { word: "elevate", instead: "a plain verb" },
];

const MODEL_TICS = [
  { word: "delve", instead: "look at" },
  { word: "landscape", instead: "a plain noun" },
  { word: "realm", instead: "a plain noun" },
  { word: "tapestry", instead: "a plain noun" },
];

export default defineConfig({
  members: ["packages/*"],
  zones: [
    { name: "docs", patterns: ["apps/docs/**"] },
    { name: "scripts", patterns: ["scripts/**"], role: "wiring" },
    { name: "tooling", patterns: ["vitest.config.ts"], role: "wiring" },
  ],
  boundaries: [
    { from: "docs", allow: [] },
    { from: "scripts", allow: [] },
  ],
  externals: ["astro:*"],
  ignoreDirectories: [...IGNORED_DIRECTORIES, "fixtures", ".astro", ".stryker-tmp", ".brainstorm", "examples"],
  command: "node ./packages/trueup/bin/trueup.js",
  maxFilesPerDirectory: 12,
  duplication: 60,
  deferAtWrite: ["no-declaration-is-written-twice"],
  readerships: true,
  colocation: true,
  testInternals: true,
  protect: ["CLAUDE.md", ".claude/settings.json"],
  text: {
    files: ["**/*.md", "*.md", "**/*.mdx"],
    strings: [
      "packages/trueup/src/claims/**",
      "packages/trueup/src/text/**",
      "packages/trueup/src/guard/**",
      "packages/trueup/src/ratchet/**",
      "packages/intents/src/**",
      "packages/schema/src/**",
    ],
    marks: ["—", "–", "--", "·"],
    words: [...PLAINER, ...MODEL_TICS],
    maxSentenceWords: 30,
    maxParagraphSentences: 5,
    maxInlineCodeWords: 4,
    maxSectionWordsWithoutExample: 200,
    links: true,
    comments: true,
  },
  runners: [
    biomeRunner({
      command: ["node_modules/.bin/biome", "lint"],
      paths: PATHS,
      write: process.env.CI === undefined,
    }),
    fallowRunner({
      command: ["node_modules/.bin/fallow"],
      categories: [...FALLOW_CATEGORIES],
      duplication: {},
    }),
    oxlintRunner({
      command: ["node_modules/.bin/oxlint"],
      paths: PATHS,
      write: process.env.CI === undefined,
    }),
  ],
});
