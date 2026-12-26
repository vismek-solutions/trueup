import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  zones: [{ name: "app", patterns: ["src/**"] }],
  isolate: [
    { siblings: "src/routes/*", except: ["_*", "-db"] },
    { siblings: "src/features/*", except: [{ shared: "-core", allow: [] }, "-db"] },
    { siblings: "src/jobs/*" },
  ],
});
