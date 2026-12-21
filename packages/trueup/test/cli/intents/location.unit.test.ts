import { describe, expect, it } from "vitest";
import { intentsModule } from "../../../src/cli/intents/location.ts";

describe("finding the intents package", () => {
  it("reads the package beside it while running off the TypeScript sources", () => {
    expect(intentsModule("/w/packages/trueup/src/cli/intents/run.ts", "/anywhere")).toBe(
      "/w/packages/intents/src/index.ts",
    );
  });
});
