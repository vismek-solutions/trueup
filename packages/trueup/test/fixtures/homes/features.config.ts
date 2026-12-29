import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  include: ["src"],
  zones: [
    { name: "entry", patterns: ["src/*.ts"] },
    { name: "features", patterns: ["src/{ui,store}/**"] },
    { name: "core", patterns: ["src/{api,domain}/**"] },
    { name: "mail", patterns: ["src/mail/**"] },
  ],
  isolate: [{ siblings: "src/*", wiring: ["src/main.ts"] }],
});
