import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  include: ["src"],
  zones: [
    { name: "ui", patterns: ["src/ui/**"], role: "tests" },
    { name: "store", patterns: ["src/store/**"], role: "tests" },
    { name: "domain", patterns: ["src/{api,domain}/**"] },
  ],
  boundaries: [
    { from: "ui", allow: ["domain"] },
    { from: "store", allow: ["domain"] },
  ],
  colocation: true,
  testInternals: true,
});
