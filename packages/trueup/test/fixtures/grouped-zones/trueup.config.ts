import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  zones: [
    { name: "app/pages", patterns: ["app/pages/**"] },
    { name: "lib/read", patterns: ["lib/read/**"] },
    { name: "lib/write", patterns: ["lib/write/**"] },
    { name: "tools/lint", patterns: ["scripts/lint/**"] },
    { name: "tools/pack", patterns: ["scripts/pack/**"] },
  ],
  boundaries: [
    { from: "app/pages", allow: ["lib/read", "lib/write"] },
    { from: "tools/lint", allow: ["app/pages", "lib/read"] },
  ],
});
