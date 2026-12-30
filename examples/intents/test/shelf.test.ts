import { expect, it } from "vitest";
import { labelFor } from "../src/shelf/label.ts";

it("shows the price with two decimals", () => {
  expect(labelFor("bread")).toBe("bread 3.40");
});
