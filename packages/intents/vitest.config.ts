import { defineConfig } from "vitest/config";
import IntentsReporter from "./src/reporter.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    exclude: ["test/fixtures/**"],
    expect: { requireAssertions: true },
    reporters: ["default", new IntentsReporter({ outputFile: "../../.trueup-intents.json" })],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
