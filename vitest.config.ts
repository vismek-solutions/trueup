import { defineConfig } from "vitest/config";
import IntentsReporter from "./packages/intents/src/reporter.ts";

export default defineConfig({
  test: {
    projects: ["packages/*"],
    reporters: ["default", new IntentsReporter({ outputFile: ".trueup-intents.json" })],
  },
});
