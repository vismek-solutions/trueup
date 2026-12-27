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
  `src/data/late.ts declares lateLabel, ${by}`,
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
      `src/data/late.ts declares 2 exports, all ${misplaced}s`,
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

  const reported = async (
    walls: readonly BoundaryRule[],
    more: { shared?: boolean; files?: Readonly<Record<string, string>> } = {},
  ) => {
    const { shared = true, files = {} } = more;
    const report = await check({
      root: ROOT,
      colocation: true,
      overlay: new Map(Object.entries(files).map(([path, text]) => [join(ROOT, path), text])),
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

  it("keeps a helper that a query needs while a boundary holds the query back", async () => {
    const files = {
      "src/data/orders.ts": `import { run } from "../client/run.ts";\nexport const orderKey = (user: string) => user.trim();\nexport const ordersOf = (user: string) => run(orderKey(user));\n`,
      "src/features/orders/page.ts": `import { orderKey, ordersOf } from "../../data/orders.ts";\nexport const page = (user: string) => [orderKey(user), ...ordersOf(user)];\n`,
    };

    expect(await reported([WALL], { files })).toEqual([]);
    expect(await reported([], { files })).toEqual([
      CLIENT,
      `src/data/orders.ts declares 2 exports, all ${misplaced}s`,
    ]);
  });

  it("is judged value by value once a second file reads a value from it", async () => {
    const files = {
      "src/data/search.ts": `import { escaped } from "../client/run.ts";\nexport const searched = (text: string) => escaped(text);\n`,
    };

    expect(await reported([WALL], { files })).toEqual([
      CLIENT,
      "src/client/run.ts declares escaped, used only by src/data/search.ts",
    ]);
  });

  it("keeps its values while a second file reads only a type built from one of them", async () => {
    const files = {
      "src/client/run.ts": `export const run = (sql: string): string[] => [sql];\nexport const limit = { rows: 20 };\nexport type Limit = typeof limit;\n`,
      "src/data/orders.ts": `import { limit, run } from "../client/run.ts";\nexport const ordersOf = (user: string) => run(user).slice(0, limit.rows);\n`,
      "src/data/search.ts": `import type { Limit } from "../client/run.ts";\nexport const searched = (text: string, { rows }: Limit) => text.slice(0, rows);\n`,
    };

    expect(await reported([WALL], { files })).toEqual([]);
  });
});
