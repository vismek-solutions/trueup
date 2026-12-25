import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  include: ["src"],
  zones: [{ name: "src", patterns: ["src/**"] }],
  text: {
    files: ["docs/**/*.md"],
    strings: ["src/*.ts"],
    marks: ["—"],
    words: [
      { word: "leverage", instead: "use" },
      { word: "in order to", instead: "to" },
    ],
    maxParagraphSentences: 2,
  },
});
