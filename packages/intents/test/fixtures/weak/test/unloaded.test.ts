import { expect, it } from "vitest";

throw new Error("this file does not load");

it("[sample/unloaded] is never declared", () => {
  expect(1).toBe(1);
});
