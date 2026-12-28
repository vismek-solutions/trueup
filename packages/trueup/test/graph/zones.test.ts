import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES } from "../support/fixtures.ts";
import { claimIn, findingsIn } from "../support/report.ts";
import { check } from "../../src/main.ts";
import type { Report } from "../../src/report/model.ts";
import { assignZones } from "../../src/zones/assign.ts";

const ROOT = "/project";
const at = (...parts: string[]): string => join(ROOT, ...parts);

describe("zone assignment", () => {
  it("assigns a file to the first zone whose pattern matches", () => {
    const zones = assignZones({
      root: ROOT,
      files: [at("src/engine/runner.ts")],
      zones: [
        { name: "engine", patterns: ["src/engine/**"] },
        { name: "everything", patterns: ["src/**"] },
      ],
    });

    expect(zones.zoneOf(at("src/engine/runner.ts"))).toBe("engine");
  });

  it("assigns to the later zone when the earlier one does not match", () => {
    const zones = assignZones({
      root: ROOT,
      files: [at("src/other/thing.ts")],
      zones: [
        { name: "engine", patterns: ["src/engine/**"] },
        { name: "everything", patterns: ["src/**"] },
      ],
    });

    expect(zones.zoneOf(at("src/other/thing.ts"))).toBe("everything");
  });

  it("collects a file that matches no zone rather than dropping it", () => {
    const zones = assignZones({
      root: ROOT,
      files: [at("stray.ts")],
      zones: [{ name: "engine", patterns: ["src/engine/**"] }],
    });

    expect(zones.zoneOf(at("stray.ts"))).toBeNull();
    expect(zones.unclassified).toEqual([at("stray.ts")]);
  });

  it("names a zone that matched nothing", () => {
    const zones = assignZones({
      root: ROOT,
      files: [at("src/engine/runner.ts")],
      zones: [
        { name: "engine", patterns: ["src/engine/**"] },
        { name: "ghost", patterns: ["src/ghost/**"] },
      ],
    });

    expect(zones.emptyZones).toEqual(["ghost"]);
  });

  it("names a pattern that matched nothing even when its zone is populated", () => {
    const zones = assignZones({
      root: ROOT,
      files: [at("src/engine/runner.ts")],
      zones: [{ name: "engine", patterns: ["src/engine/**", "src/kernel/**"] }],
    });

    expect(zones.emptyZones).toEqual([]);
    expect(zones.deadPatterns).toEqual([{ zone: "engine", pattern: "src/kernel/**" }]);
  });

  it("reports the files it placed in a zone", () => {
    const zones = assignZones({
      root: ROOT,
      files: [at("src/engine/a.ts"), at("src/engine/b.ts"), at("src/domain/c.ts")],
      zones: [
        { name: "engine", patterns: ["src/engine/**"] },
        { name: "domain", patterns: ["src/domain/**"] },
      ],
    });

    expect(zones.filesIn("engine")).toEqual([at("src/engine/a.ts"), at("src/engine/b.ts")]);
    expect(zones.filesIn("domain")).toEqual([at("src/domain/c.ts")]);
  });
});

const ZONED = join(FIXTURES, "zoned");

const withAGhostZone = (): Promise<Report> =>
  check({
    root: ZONED,
    zones: [
      { name: "engine", patterns: ["engine/**"] },
      { name: "domain", patterns: ["domain/**"] },
      { name: "ghost", patterns: ["ghost/**"] },
    ],
  });

describe("a check run", () => {
  it("runs every claim in one pass rather than stopping at the first failure", async () => {
    const firing = (await withAGhostZone()).claims
      .filter((claim) => claim.findings.length > 0)
      .map((claim) => claim.claim);

    expect(firing.sort()).toEqual([
      "every-file-belongs-to-a-zone",
      "every-import-resolves",
      "every-zone-has-a-file",
      "every-zone-pattern-matches-a-file",
    ]);
  });

  it("names the file no zone took, and where it is", async () => {
    expect(findingsIn(await withAGhostZone(), "every-file-belongs-to-a-zone")).toEqual([
      {
        severity: "error",
        message: "matches no zone",
        file: join(ZONED, "stray.ts"),
        start: null,
      },
    ]);
  });

  it("names the zone that matched nothing, which is a rule nothing applies", async () => {
    expect(findingsIn(await withAGhostZone(), "every-zone-has-a-file")).toEqual([
      { severity: "error", message: "zone ghost matches no file", file: null, start: null },
    ]);
  });

  it("names the pattern that matched nothing, not just the zone holding it", async () => {
    expect(findingsIn(await withAGhostZone(), "every-zone-pattern-matches-a-file")).toEqual([
      { severity: "error", message: "zone ghost pattern ghost/** matches no file", file: null, start: null },
    ]);
  });

  it("tells the reader what each silence means and how to end it", async () => {
    const report = await withAGhostZone();

    const unzoned = claimIn(report, "every-file-belongs-to-a-zone")?.guidance ?? "";
    const empty = claimIn(report, "every-zone-has-a-file")?.guidance ?? "";
    const dead = claimIn(report, "every-zone-pattern-matches-a-file")?.guidance ?? "";

    expect(unzoned).toContain("A file matches no zone, so no boundary or seam rule applies to it.");
    expect(unzoned).toContain("- Move it under an existing zone.");
    expect(unzoned).toContain("- Or leave its folder out with `ignoreDirectories`");
    expect(unzoned, "the key alone would bring node_modules back").toContain("spread `IGNORED_DIRECTORIES` into it");
    expect(unzoned, "advice about a rulebook nobody added").not.toContain("`members`");
    expect(empty).toContain("A declared zone matches nothing, which silently disables every rule naming it.");
    expect(empty).toContain("- Fix its patterns.");
    expect(dead).toContain("A zone pattern matches nothing.");
    expect(dead).toContain("- Fix the pattern, or delete it.");
    for (const planned of [empty, dead]) {
      expect(planned).toContain("still to come, leave the finding for a person to accept into the baseline.");
    }
  });

  it("tells a rulebook the root does not read from any other file in no zone, each with its own remedy", async () => {
    const claim = "every-file-belongs-to-a-zone";
    const overlay = new Map([[join(ZONED, "loose/trueup.config.ts"), "export default {};\n"]]);
    const zones = [{ name: "known", patterns: ["engine/**", "domain/**"] }];
    const together = await check({ root: ZONED, zones, overlay });
    const alone = await check({ root: ZONED, zones: [...zones, { name: "rest", patterns: ["stray.ts"] }], overlay });

    expect(findingsIn(together, claim).map(({ file, message }) => [file, message])).toEqual([
      [join(ZONED, "loose/trueup.config.ts"), "is a rulebook that the root rulebook does not read"],
      [join(ZONED, "stray.ts"), "matches no zone"],
    ]);
    expect(claimIn(together, claim)?.guidance).toMatch(/- Name its folder under `members`[\s\S]*\n\nA file matches no zone/);
    expect(claimIn(alone, claim)?.guidance).toContain("- Name its folder under `members` in the root rulebook first.");
    expect(claimIn(alone, claim)?.guidance).not.toContain("- Move it under an existing zone.");
  });

  it("reports every claim it ran, found nothing or not, and runs none whose key is absent", async () => {
    const report = await check({
      root: join(FIXTURES, "zoned"),
      zones: [{ name: "everything", patterns: ["**"] }],
    });

    expect(report.claims.map((claim) => claim.claim)).toEqual([
      "the-analysis-reached-files",
      "every-import-resolves",
      "every-imported-name-is-exported",
      "every-imported-name-is-unambiguous",
      "every-file-belongs-to-a-zone",
      "every-zone-has-a-file",
      "every-zone-pattern-matches-a-file",
      "every-rule-names-a-declared-zone",
      "no-zones-form-a-cycle",
    ]);
  });

  it("reports coverage alongside findings so a clean run can be told from an empty one", async () => {
    const report = await check({
      root: join(FIXTURES, "zoned"),
      zones: [
        { name: "engine", patterns: ["engine/**"] },
        { name: "domain", patterns: ["domain/**"] },
        { name: "loose", patterns: ["*.ts"] },
      ],
    });

    expect(report.coverage.files).toBe(3);
    expect(report.coverage.filesByZone).toEqual({ engine: 1, domain: 1, loose: 1 });
    expect(report.coverage.unclassifiedFiles).toBe(0);
    expect(report.coverage.symbolEdges).toBe(1);
    expect(report.coverage.unresolvedImports).toBe(1);
  });

  it("fails when no file was analysed instead of passing vacuously", async () => {
    const report = await check({
      root: join(FIXTURES, "zoned"),
      zones: [{ name: "everything", patterns: ["**"] }],
      extensions: [".nothing"],
    });

    const reached = report.claims.find((claim) => claim.claim === "the-analysis-reached-files");
    expect(reached?.findings).toHaveLength(1);
  });
});
