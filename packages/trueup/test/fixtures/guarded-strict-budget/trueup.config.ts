import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  include: ["src"],
  zones: [
    { name: "domain", patterns: ["src/domain/**"] },
    { name: "planned", patterns: ["src/planned/**"] },
  ],
  reviewable: { additions: 10, deletions: 10, severity: "error" },
  changes: {
    since: (_root, base) => ({
      kind: "measured",
      base,
      files: [{ file: "src/domain/thing.ts", added: 44, removed: 2 }],
    }),
  },
});
