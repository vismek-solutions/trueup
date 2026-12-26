import { join } from "node:path";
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

describe("a shared zone that only one file reads so far", () => {
  const ROOT = fixtureAt("first-query");
  const QUERY = `src/data/orders.ts declares ordersOf, ${misplaced}`;
  const CLIENT = "src/client/run.ts declares run, used only by src/data/orders.ts";

  const reported = async (walls: readonly BoundaryRule[], more: { shared?: boolean; search?: string } = {}) => {
    const { shared = true, search } = more;
    const report = await check({
      root: ROOT,
      colocation: true,
      overlay: search === undefined ? undefined : new Map([[join(ROOT, "src/data/search.ts"), search]]),
      boundaries: walls,
      zones: [
        { name: "spec", patterns: ["src/spec/**"], role: "tests" },
        { name: "client", patterns: ["src/client/**"], shared },
        { name: "data", patterns: ["src/data/**"], shared: true },
        { name: "features", patterns: ["src/features/**"] },
      ],
    });
    const claim = claimIn(report, "no-value-is-declared-away-from-its-only-consumer");

    return claim?.findings.map(({ file, message }) => `${file?.slice(ROOT.length + 1)} ${message}`) ?? [];
  };

  it("keeps its values while a boundary holds back a zone that may reach the reader", async () => {
    expect(await reported([WALL])).toEqual([]);
  });

  it("gives them up when no boundary holds back a zone that counts, or the zone is not shared", async () => {
    expect(await reported([])).toEqual([CLIENT, QUERY]);
    expect(await reported([{ ...WALL, from: "spec" }])).toEqual([CLIENT, QUERY]);
    expect(await reported([{ ...WALL, anchor: "imported-module" }])).toEqual([CLIENT, QUERY]);
    expect(await reported([{ from: "features", allow: [] }])).toEqual([CLIENT]);
    expect(await reported([WALL], { shared: false })).toEqual([CLIENT]);
  });

  it("is judged value by value once a second file reads anything from it", async () => {
    const search = `import { escaped } from "../client/run.ts";\nexport const searched = (text: string) => escaped(text);\n`;

    expect(await reported([WALL], { search })).toEqual([
      CLIENT,
      "src/client/run.ts declares escaped, used only by src/data/search.ts",
    ]);
  });
});
