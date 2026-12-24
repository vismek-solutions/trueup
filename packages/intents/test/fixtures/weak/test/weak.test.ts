import { afterAll, describe, expect, it } from "vitest";
import { total } from "../src/price.ts";

let tries = 0;

it("[sample/clean] adds the prices", () => {
  expect(total([1, 2])).toBe(3);
});

it.skip("[sample/skipped] never runs", () => {
  expect(total([1, 2])).toBe(3);
});

it("[sample/partly-skipped] runs", () => {
  expect(total([1, 2])).toBe(3);
});

it.skip("[sample/partly-skipped] never runs", () => {
  expect(total([1, 2])).toBe(3);
});

it("[sample/retried] passes on the second try", { retry: 1 }, () => {
  tries += 1;
  expect(tries).toBe(2);
});

it.fails("[sample/expected-failure] is known to be wrong", () => {
  expect(total([1, 2])).toBe(4);
});

describe("a group", () => {
  it.fails("[sample/expected-failure] is known to be wrong inside a group", () => {
    expect(total([1, 2])).toBe(4);
  });
});

it("[sample/no-expect] checks nothing", () => {});

it("[sample/failing] is wrong", () => {
  expect(total([1, 2])).toBe(4);
});

it("[sample/failing] is wrong on every try", { retry: 1 }, () => {
  expect(total([1, 2])).toBe(4);
});

describe("a group whose hook throws", () => {
  afterAll(() => {
    throw new Error("the hook failed");
  });

  describe("around a group of its own", () => {
    it("[sample/broken-hook] passes before the hook runs", () => {
      expect(total([1, 2])).toBe(3);
    });
  });
});

if (process.env.NEVER_SET !== undefined) {
  it("[sample/conditional] is not declared here", () => {
    expect(total([1, 2])).toBe(3);
  });
}
