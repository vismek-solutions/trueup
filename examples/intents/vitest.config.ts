import IntentsReporter from "@vismek-solutions/trueup-intents/reporter";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    reporters: ["default", new IntentsReporter({ outputFile: ".trueup-intents.json" })],
  },
});
