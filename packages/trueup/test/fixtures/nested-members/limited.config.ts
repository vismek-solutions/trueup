import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  maxFilesPerDirectory: 8,
  members: ["packages/lib", "packages/lib/plugins/red"],
});
