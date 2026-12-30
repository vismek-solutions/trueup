import { defineConfig } from "@vismek-solutions/trueup";

export default defineConfig({
  zones: [
    { name: "tests", patterns: ["test/**"], role: "tests" },
    { name: "catalog", patterns: ["src/catalog/**"] },
    { name: "shelf", patterns: ["src/shelf/**"] },
    { name: "checkout", patterns: ["src/checkout/**"] },
    { name: "app", patterns: ["src/app.ts"], role: "wiring" },
    { name: "tooling", patterns: ["vitest.config.ts"], role: "wiring" },
  ],
  boundaries: [
    { from: "catalog", allow: [] },
    { from: "shelf", allow: ["catalog"] },
    { from: "checkout", allow: ["catalog"] },
  ],
  maxFilesPerDirectory: 12,
  duplication: 60,
});
