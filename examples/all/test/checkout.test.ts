import { expect, it } from "vitest";
import { totalOf } from "../src/checkout/total.ts";

it("[checkout/discount-once] takes a code off once when it is entered twice", () => {
  expect(totalOf(["apple", "bread"], ["WINTER", "WINTER"])).toBe(360);
});

it("[checkout/empty-basket] refuses to add up an empty basket", () => {
  expect(() => totalOf([], [])).toThrow("Your basket is empty");
});

it("[checkout/technical] rounds a discounted price to whole cents", () => {
  expect(totalOf(["cheese"], ["WINTER"])).toBe(719);
});
