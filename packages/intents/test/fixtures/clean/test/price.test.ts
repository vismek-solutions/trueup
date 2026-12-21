import { expect, it } from "vitest";
import { total } from "../src/price.ts";

it("[sample/clean] adds the prices", () => {
  expect(total([1, 2])).toBe(3);
});
