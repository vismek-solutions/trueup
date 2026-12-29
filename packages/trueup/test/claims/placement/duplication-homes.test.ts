import { describe, expect, it } from "vitest";
import { fixtureAt } from "../../support/fixtures.ts";
import { guidanceIn, messagesIn } from "../../support/report.ts";
import { check } from "../../../src/main.ts";
import type { BoundaryRule } from "../../../src/claims/boundary.ts";
import type { Report } from "../../../src/report/model.ts";
import type { ZoneRole } from "../../../src/zones/model.ts";

type Options = Partial<Parameters<typeof check>[0]>;

const ROOT = fixtureAt("copied-across");
const CLAIM = "no-declaration-is-written-twice";

const zonesWith = (roles: Readonly<Record<string, ZoneRole>> = {}) =>
  ["app", "web", "store", "lib"].map((name) => ({
    name,
    patterns: [`src/${name}/**`],
    ...(roles[name] === undefined ? {} : { role: roles[name] }),
  }));

const LAYERED: BoundaryRule[] = [
  { from: "app", allow: ["store", "lib"] },
  { from: "web", allow: ["store", "lib"] },
  { from: "store", allow: ["lib"] },
  { from: "lib", allow: [] },
];

const SEALED: BoundaryRule[] = [
  { from: "app", allow: [] },
  { from: "web", allow: [] },
];

const written = (files: Readonly<Record<string, string>>): Options => ({
  overlay: new Map(Object.entries(files).map(([path, text]) => [`${ROOT}/src/${path}`, text])),
});

const report = (options: Options): Promise<Report> =>
  check({ root: ROOT, zones: zonesWith(), duplication: 40, ...options });

const saidOf = (name: string, checked: Report): string =>
  messagesIn(checked, CLAIM).find((message) => message.startsWith(`declares ${name},`)) ?? "";

const about = async (name: string, boundaries: BoundaryRule[], options: Options = {}): Promise<string> =>
  saidOf(name, await report({ boundaries, ...options }));

describe("saying where a copy written in two zones could be shared", () => {
  it("names the zone that reaches what the declaration needs, also through a helper beside it", async () => {
    const throughHelper = [
      'import { rows } from "../store/table.js";',
      "const first = () => rows[0];",
      "export const total = (factor: number): number => (first() ?? 0) * factor;",
      "",
    ].join("\n");
    const helped = written({ "app/totals.ts": throughHelper, "web/totals.ts": throughHelper });
    const inStore = "declares total, which is written the same way in src/web/totals.ts, and a shared copy may live in store";

    expect(await about("total", LAYERED)).toBe(inStore);
    expect(await about("total", LAYERED, helped)).toBe(inStore);
  });

  it("names every zone that would do, ordered by name rather than by the rulebook", async () => {
    expect(await about("slug", LAYERED)).toBe(
      "declares slug, which is written the same way in src/web/slugs.ts, and a shared copy may live in lib or store",
    );
  });

  it("says so when no zone may be reached from every copy", async () => {
    expect(await about("slug", SEALED)).toBe(
      "declares slug, which is written the same way in src/web/slugs.ts, and no zone may hold a copy all of them could reach",
    );
  });

  it("stays quiet when the copies are in one zone, or in one zone and in none", async () => {
    const tidy = 'export const tidy = (text: string): string => text.replace(/\\s+/gu, " ").trim();\n';

    expect(await about("tidy", LAYERED)).toBe("declares tidy, which is written the same way in src/app/tidy.ts");
    expect(await about("tidy", LAYERED, written({ "loose.ts": tidy }))).toBe(
      "declares tidy, which is written the same way in src/app/tidy.ts, src/loose.ts",
    );
  });
});

const FOUND = "declares slug, which is written the same way in src/web/slugs.ts, and";
const EITHER_WAY: BoundaryRule[] = [
  { from: "web", allow: ["app"] },
  { from: "app", allow: ["web"] },
];

describe("naming only homes the rules between folders accept", () => {
  const APART = "no-sibling-directory-reaches-another";
  const OUTSIDE = "the new zone has to lie outside that group";

  it("leaves out a zone that the sibling rule keeps a copy from reaching", async () => {
    const apart = await report({ boundaries: LAYERED, isolate: [{ siblings: "src/*" }] });
    const shared = await report({ boundaries: LAYERED, isolate: [{ siblings: "src/*", except: ["lib"] }] });

    expect(saidOf("slug", apart)).toBe(
      `${FOUND} a shared copy needs a zone of its own, because ${APART} would report it in lib and store`,
    );
    expect(guidanceIn(apart, CLAIM)).toContain(OUTSIDE);
    expect(saidOf("slug", shared)).toBe(`${FOUND} a shared copy may live in lib`);
    expect(saidOf("total", shared)).toContain(`because ${APART} would report it in store`);
    expect(guidanceIn(await report({ boundaries: SEALED }), CLAIM)).not.toContain(OUTSIDE);
  });

  it("judges a zone that has no file yet by the folder its pattern names", async () => {
    const isolate = [{ siblings: "src/*" }, { siblings: "gone/*" }];
    const boundaries = LAYERED.map(({ from, allow }) => ({ from, allow: [...allow, "words"] }));
    const slugWith = (pattern: string): Promise<string> =>
      about("slug", boundaries, { zones: [...zonesWith(), { name: "words", patterns: [pattern] }], isolate });

    expect(await slugWith("words/**")).toBe(`${FOUND} a shared copy may live in words`);
    expect(await slugWith("src/words/**")).toContain(`because ${APART} would report it in lib and store and words`);
    expect(await slugWith("src/*/words/**")).toBe(`${FOUND} a shared copy may live in words`);
  });

  it("leaves out a zone where the shared copy would close a cycle", async () => {
    const reading = written({
      "web/title.ts": 'export const title = "web";\n',
      "app/page.ts": 'import { title } from "../web/title.js";\n\nexport const page = title;\n',
    });

    expect(await about("slug", EITHER_WAY)).toBe(`${FOUND} a shared copy may live in app or web`);
    expect(await about("slug", EITHER_WAY, reading)).toBe(`${FOUND} a shared copy may live in web`);
  });

  it("names the sibling rule when it closes the one zone that colocation leaves", async () => {
    const zones = zonesWith({ app: "wiring" });
    const isolate = [{ siblings: "src/*" }];

    expect(await about("slug", EITHER_WAY, { zones, isolate, colocation: true })).toBe(
      `${FOUND} no zone may hold a shared copy, because ${APART} reports it in web and colocation reports it anywhere else`,
    );
  });
});

describe("naming only homes the colocation check accepts", () => {
  const colocated = (boundaries: BoundaryRule[], options: Options = {}): Promise<Report> =>
    report({ boundaries, colocation: true, ...options });

  const slugIn = async (...asked: Parameters<typeof colocated>): Promise<string> =>
    saidOf("slug", await colocated(...asked));

  it("asks for a new zone when each home would keep one reader outside it", async () => {
    const reversed = zonesWith().reverse();

    expect(await slugIn(EITHER_WAY, { zones: reversed, colocation: false })).toBe(`${FOUND} a shared copy may live in app or web`);
    expect(await slugIn(EITHER_WAY, { zones: reversed })).toBe(
      `${FOUND} a shared copy needs a zone of its own, because colocation would report it in app and web`,
    );
    expect(await slugIn(LAYERED)).toBe(`${FOUND} a shared copy may live in lib or store`);
  });

  it("asks for a second reader when a role silences the other one, since no zone closes that", async () => {
    const zones = zonesWith({ app: "wiring" });
    const kind = 'export type Kind = { readonly text: string; readonly size: "short" | "long" };\n';
    const slug = 'export const slug = (text: string): string => text.trim().toLowerCase().split(" ").join("-");\n';
    const shutOut = await colocated(LAYERED, { zones, ...written({ "app/kind.ts": kind, "web/kind.ts": kind }) });
    const besideLoose = await colocated(LAYERED, { zones, ...written({ "loose.ts": slug }) });
    const keptOut =
      "and no zone may hold a shared copy, because the boundaries keep it out of web and colocation reports it anywhere else";

    expect(saidOf("slug", shutOut)).toBe(`declares slug, which is written the same way in src/web/slugs.ts, ${keptOut}`);
    expect(saidOf("slug", besideLoose)).toBe(
      `declares slug, which is written the same way in src/loose.ts, src/web/slugs.ts, ${keptOut}`,
    );
    expect(saidOf("Kind", shutOut)).toContain("a shared copy may live in lib or store");
    expect(guidanceIn(shutOut, CLAIM)).toContain("a new zone closes nothing");

    const reachable = await colocated(EITHER_WAY, { zones });
    expect(saidOf("slug", reachable)).toBe(`${FOUND} a shared copy may live in web`);
    expect(guidanceIn(reachable, CLAIM)).toContain("declare one that every caller may reach.\n- Copies in two packages");
  });

  it("asks for a zone with the tests role when only tests use a copy, whoever names its type", async () => {
    const naming = written({
      "web/page.ts": 'import type { slug } from "./slugs.js";\n\nexport type Page = ReturnType<typeof slug>;\n',
    });
    const forTests = `${FOUND} a shared copy needs a zone with the tests role, because only tests use it`;

    expect(await slugIn(LAYERED, { zones: zonesWith({ app: "tests", web: "tests" }) })).toBe(forTests);
    expect(await slugIn(LAYERED, { zones: zonesWith({ app: "tests" }), ...naming })).toBe(forTests);
  });

  it("counts the files that import a copy, and the file that holds it only when it uses it", async () => {
    const slug = 'export const slug = (text: string): string => text.includes("  ") ? slug(text.trim()) : text.toLowerCase();\n';
    const beside = 'export const label = "slug";\nexport const labelled = label;\n';
    const elsewhere = 'import { label } from "../app/slugs.js";\nimport { slug } from "../lib/spare.js";\n\nexport const rows = [label, slug];\n';
    const readBeside = (app: string, table = elsewhere): Promise<string> =>
      slugIn(
        [
          { from: "app", allow: ["lib"] },
          { from: "web", allow: ["app", "lib"] },
        ],
        written({
          "app/slugs.ts": app,
          "web/slugs.ts": slug,
          "web/page.ts": 'import { slug } from "../app/slugs.js";\n\nexport const page = slug("A b");\n',
          "lib/spare.ts": 'export const slug = "spare";\n',
          "store/table.ts": table,
        }),
      );

    expect(await readBeside(`${slug}${beside}`)).toBe(`${FOUND} a shared copy may live in web`);
    expect(await readBeside(`${slug}export const title = slug("A b");\n`)).toBe(`${FOUND} a shared copy may live in lib`);
    expect(await readBeside(`export const title = () => slug("A b");\n${slug}`)).toBe(`${FOUND} a shared copy may live in lib`);
    expect(await readBeside(slug, 'import { slug } from "../app/slugs.js";\n\nexport const rows = [slug("A b")];\n')).toBe(
      `${FOUND} a shared copy may live in app or lib`,
    );
  });

  it("lets a zone that holds a copy keep a type, since readers of a type are never counted", async () => {
    const slug = 'export type slug = { readonly text: string; readonly kind: "short" | "long" };\n';

    expect(await slugIn(EITHER_WAY, written({ "app/slugs.ts": slug, "web/slugs.ts": slug }))).toBe(
      `${FOUND} a shared copy may live in app or web`,
    );
  });
});
