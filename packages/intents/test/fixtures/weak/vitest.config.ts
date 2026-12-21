import { defineConfig } from "vitest/config";
import IntentsReporter from "../../../src/reporter.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    expect: { requireAssertions: true },
    reporters: [new IntentsReporter({ outputFile: "results.json" })],
  },
});
