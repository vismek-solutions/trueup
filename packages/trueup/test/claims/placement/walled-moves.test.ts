import { describe, expect, it } from "vitest";
import { fixtureAt } from "../../support/fixtures.ts";
import { claimIn } from "../../support/report.ts";
import type { BoundaryRule } from "../../../src/claims/boundary.ts";
import { check } from "../../../src/main.ts";

const WALLED = fixtureAt("walled");
const WALL: BoundaryRule = { from: "features", allow: ["data"] };

const placed = async (wall?: BoundaryRule) => {
  const report = await check({
    root: WALLED,
    colocation: true,
    boundaries: [{ from: "data", allow: ["client"] }, ...(wall === undefined ? [] : [wall])],
    zones: [
      { name: "client", patterns: ["src/client/**"], shared: true },
      { name: "data", patterns: ["src/data/**"] },
      { name: "features", patterns: ["src/features/**"] },
    ],
  });
  const claim = claimIn(report, "no-value-is-declared-away-from-its-only-consumer");

  return claim?.findings.map(({ file, message }) => `${file?.slice(WALLED.length + 1)} ${message}`) ?? [];
};

const by = "used only by src/features/orders/page.ts";
const misplaced = `${by}, so the file is in the wrong directory rather than the declaration`;

const free = [
  `src/data/label.ts declares orderLabel, ${misplaced}`,
  `src/data/rates.ts declares vatOn, ${by}`,
  `src/data/summary.ts declares firstSummaryOf, ${by}`,
  `src/data/totals.ts declares euro, ${by}`,
  `src/data/totals.ts declares percent, ${by}`,
];

describe("a value whose only consumer may not reach what the value is built on", () => {
  it("stays where it is, while a neighbour that needs nothing forbidden is still sent to that consumer", async () => {
    expect(await placed(WALL)).toEqual(free);
  });

  it("is reported again once only running code has to respect the boundary and the value needs a type", async () => {
    const withShape = [...free, `src/data/shape.ts declares idOf, ${misplaced}`].sort();

    expect(await placed({ ...WALL, ignoreTypeOnly: true })).toEqual(withShape);
  });

  it("is reported when no boundary holds the consumer, or only one between packages does", async () => {
    const everything = [
      `src/data/label.ts declares orderLabel, ${misplaced}`,
      `src/data/orders.ts declares ordersOf, ${misplaced}`,
      `src/data/rates.ts declares vatOn, ${misplaced}`,
      `src/data/shape.ts declares idOf, ${misplaced}`,
      `src/data/summary.ts declares firstSummaryOf, ${by}`,
      `src/data/teams.ts declares default, ${misplaced}`,
      `src/data/totals.ts declares 3 exports, all ${misplaced}s`,
      `src/data/users.ts declares usersOf, ${misplaced}`,
    ];

    expect(await placed()).toEqual(everything);
    expect(await placed({ ...WALL, anchor: "imported-module" })).toEqual(everything);
  });
});
