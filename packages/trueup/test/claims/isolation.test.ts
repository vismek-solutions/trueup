import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureAt } from "../support/fixtures.ts";
import { claimIn, findingsIn, messagesIn, reportForConfig } from "../support/report.ts";
import type { IsolationRule } from "../../src/claims/isolation/siblings.ts";
import { check } from "../../src/main.ts";
import type { Report } from "../../src/report/model.ts";

const ROOT = fixtureAt("routes");
const CLAIM = "no-sibling-directory-reaches-another";

const runWith = (...isolate: IsolationRule[]): Promise<Report> =>
  check({
    root: ROOT,
    zones: [{ name: "app", patterns: ["src/**"] }],
    ...(isolate.length === 0 ? {} : { isolate }),
  });

describe("keeping sibling directories apart", () => {
  it("says nothing until a group is declared", async () => {
    expect((await runWith()).claims.find((claim) => claim.claim === CLAIM)).toBeUndefined();
  });

  it("reports one sibling reaching another", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM)).toContain(
      "is a and may not reach sibling b: thing from src/routes/b/thing.ts",
    );
  });

  it("names the file that reached, not the one that was reached", async () => {
    const findings = findingsIn(await runWith({ siblings: "src/routes/*" }), CLAIM);
    const reaching = findings.find((finding) =>
      finding.message.startsWith("is a and may not reach sibling b"),
    );

    expect(reaching?.file).toBe(join(ROOT, "src/routes/a/page.ts"));
  });

  it("groups a file by its top directory however deep it sits", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM)).toContain(
      "is c and may not reach sibling b: thing from src/routes/b/thing.ts",
    );
  });

  it("warns rather than passing quietly when the pattern finds only one sibling, however deep it reaches", async () => {
    const shallow = await runWith({ siblings: "src/routes/c/*" });
    const deeper = await runWith({ siblings: "src/routes/*/*" });

    expect([...messagesIn(shallow, CLAIM), ...messagesIn(deeper, CLAIM)]).toEqual([
      "`src/routes/c/*` matches only deep, so it is keeping nothing apart yet",
      "`src/routes/*/*` matches only c/deep, so it is keeping nothing apart yet",
    ]);
    expect(findingsIn(shallow, CLAIM).map((finding) => finding.severity)).toEqual(["warning"]);
  });

  it("drops the warning once there are siblings to keep apart", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM).join()).not.toContain(
      "keeping nothing apart",
    );
  });

  it("names a group by its own directory when a globstar above it matched nothing", async () => {
    expect(messagesIn(await runWith({ siblings: "src/**/routes/*" }), CLAIM)).toEqual([
      "is _shared and may not reach sibling b: thing from src/routes/b/thing.ts",
      "is a and may not reach sibling .internal: hidden from src/routes/.internal/hidden.ts",
      "is a and may not reach sibling b: thing from src/routes/b/thing.ts",
      "is a and may not reach sibling _shared: util from src/routes/_shared/util.ts",
      "is c and may not reach sibling b: thing from src/routes/b/thing.ts",
    ]);
  });

  it("says nothing when a grouped file reaches one in no group, or an import it could not resolve", async () => {
    const reached = messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM);

    expect(reached.some((message) => message.includes("root-util"))).toBe(false);
    expect(reached.some((message) => message.includes("node:path"))).toBe(false);
  });

  it("reports these crossings and no others, so a lost or invented one is a failure", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM)).toEqual([
      "is _shared and may not reach sibling b: thing from src/routes/b/thing.ts",
      "is a and may not reach sibling .internal: hidden from src/routes/.internal/hidden.ts",
      "is a and may not reach sibling b: thing from src/routes/b/thing.ts",
      "is a and may not reach sibling _shared: util from src/routes/_shared/util.ts",
      "is c and may not reach sibling b: thing from src/routes/b/thing.ts",
    ]);
  });

  it("reports a sibling that only passes another's code on, or only runs it", async () => {
    const door = join(ROOT, "src/routes/b/door.ts");
    const report = await check({
      root: ROOT,
      zones: [{ name: "app", patterns: ["src/**"] }],
      isolate: [{ siblings: "src/routes/*" }],
      overlay: new Map([[door, 'export { util } from "../_shared/util.ts";\nimport "../_shared/util.ts";\n']]),
    });

    expect(findingsIn(report, CLAIM).filter((finding) => finding.file === door).map((finding) => finding.message)).toEqual([
      "is b and may not reach sibling _shared: util from src/routes/_shared/util.ts",
      "is b and may not reach sibling _shared: * from src/routes/_shared/util.ts",
    ]);
  });

  it("leaves a file at the parent ungrouped, so it is neither offender nor target", async () => {
    const reached = messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM);

    expect(reached.some((message) => message.startsWith("is index.ts"))).toBe(false);
    expect(reached.some((message) => message.includes("routes/index.ts"))).toBe(false);
  });

  it("says nothing about a file reaching its own group, which is the whole point of a group", async () => {
    const reached = messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM);

    expect(reached.some((message) => message.includes("helper"))).toBe(false);
  });

  it("keeps a dot-prefixed directory apart like any other, rather than overlooking it", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM)).toContain(
      "is a and may not reach sibling .internal: hidden from src/routes/.internal/hidden.ts",
    );
  });

  it("reports a crossing as an error, not a warning", async () => {
    const severities = findingsIn(await runWith({ siblings: "src/routes/*" }), CLAIM).map(
      (finding) => finding.severity,
    );

    expect(new Set(severities)).toEqual(new Set(["error"]));
  });

  it("exempts a directory everyone is meant to share, as somewhere they may reach", async () => {
    const shared = messagesIn(await runWith({ siblings: "src/routes/*", except: ["_shared"] }), CLAIM);

    expect(shared).not.toContain(
      "is a and may not reach sibling _shared: util from src/routes/_shared/util.ts",
    );
    expect(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM)).toContain(
      "is a and may not reach sibling _shared: util from src/routes/_shared/util.ts",
    );
  });

  it("still reports that directory reaching back into one of the islands", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*", except: ["_shared"] }), CLAIM)).toContain(
      "is _shared, which the group shares, and may not reach into sibling b: thing from src/routes/b/thing.ts",
    );
  });

  it("says why the exemption did not cover it, rather than repeating the sibling wording", async () => {
    const said = messagesIn(await runWith({ siblings: "src/routes/*", except: ["_shared"] }), CLAIM);

    expect(said.some((message) => message.includes("which the group shares"))).toBe(true);
  });

  it("takes a pattern, so a convention covers the directories following it and the ones added later", async () => {
    const named = messagesIn(await runWith({ siblings: "src/routes/*", except: ["_shared"] }), CLAIM);
    const convention = messagesIn(await runWith({ siblings: "src/routes/*", except: ["_*"] }), CLAIM);

    expect(convention).toEqual(named);
  });

  it("lets a wildcard exemption reach a dot-prefixed directory, which it groups like any other", async () => {
    const said = messagesIn(await runWith({ siblings: "src/routes/*", except: ["*internal"] }), CLAIM);

    expect(said).not.toContain(
      "is a and may not reach sibling .internal: hidden from src/routes/.internal/hidden.ts",
    );
  });

  it("exempts nothing when the list is empty or its pattern matches no group, rather than everything", async () => {
    const kept = messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM);
    const empty = await runWith({ siblings: "src/routes/*", except: [] });
    const unmatched = await runWith({ siblings: "src/routes/*", except: ["nothing-here-*"] });

    expect(messagesIn(empty, CLAIM)).toEqual(kept);
    expect(messagesIn(unmatched, CLAIM)).toEqual(kept);
  });

  it("treats each combination of wildcards as its own island, and groups nothing shallower", async () => {
    expect(messagesIn(await runWith({ siblings: "src/*/*" }), CLAIM)).toEqual([
      "is routes/_shared and may not reach sibling routes/b: thing from src/routes/b/thing.ts",
      "is routes/a and may not reach sibling routes/.internal: hidden from src/routes/.internal/hidden.ts",
      "is routes/a and may not reach sibling routes/b: thing from src/routes/b/thing.ts",
      "is routes/a and may not reach sibling routes/_shared: util from src/routes/_shared/util.ts",
      "is routes/c and may not reach sibling routes/b: thing from src/routes/b/thing.ts",
    ]);
  });

  it("leaves out the directories a negated group names, and keeps the rest as islands", async () => {
    expect(messagesIn(await runWith({ siblings: "src/!(routes)/*" }), CLAIM)).toEqual([
      "`src/!(routes)/*` matches no directory, so nothing is being kept apart",
    ]);
    expect(messagesIn(await runWith({ siblings: "src/!(pages)/*" }), CLAIM)).toEqual(
      messagesIn(await runWith({ siblings: "src/*/*" }), CLAIM),
    );
  });

  it("keeps the same route name in two apps apart, and each app's routes from each other", async () => {
    const root = fixtureAt("many-routes");
    const report = await check({
      root,
      zones: [{ name: "apps", patterns: ["apps/**"] }],
      isolate: [{ siblings: "apps/*/src/routes/*" }],
    });

    expect(messagesIn(report, "every-import-resolves")).toEqual([]);
    expect(messagesIn(report, CLAIM)).toEqual([
      "is ui/a and may not reach sibling ui/b: thing from apps/ui/src/routes/b/thing.ts",
      "is web/a and may not reach sibling ui/a: page from apps/ui/src/routes/a/page.ts",
    ]);
  });

  it("fails rather than passing quietly when the pattern matches no directory, or has no wildcard", async () => {
    const missing = await runWith({ siblings: "src/pages/*" });
    const plain = await runWith({ siblings: "src/routes" });

    expect([...messagesIn(missing, CLAIM), ...messagesIn(plain, CLAIM)]).toEqual([
      "`src/pages/*` matches no directory, so nothing is being kept apart",
      "`src/routes` matches no directory, so nothing is being kept apart",
    ]);
    expect(findingsIn(missing, CLAIM).map((finding) => finding.severity)).toEqual(["error"]);
  });

  it("takes the rule from the member that owns the shape, resolved against its directory", async () => {
    const report = await reportForConfig(join(fixtureAt("member-isolate"), "trueup.config.ts"));

    expect(messagesIn(report, CLAIM)).toEqual([
      "is a and may not reach sibling b: thing from apps/web/src/routes/b/thing.ts",
      "is shared, which the group shares, and may not reach into sibling b: thing from apps/web/src/routes/b/thing.ts",
    ]);
  });

  it("reads a member's `except` as the group names its own pattern captures", async () => {
    const report = await reportForConfig(join(fixtureAt("member-isolate"), "trueup.config.ts"));

    expect(messagesIn(report, CLAIM).join()).not.toContain("chrome");
  });

  it("tells the reader that widening the exception is not the fix", async () => {
    const claim = (await runWith({ siblings: "src/routes/*" })).claims.find(
      (entry) => entry.claim === CLAIM,
    );
    expect(claim?.guidance).toContain("- Listing the reached-into sibling in `except`.");
  });
});

const LOOSE = "no-file-sits-loose-beside-a-group";

describe("a file sitting beside a group rather than in one", () => {
  it("says nothing until the rule says which files may sit there", async () => {
    expect(claimIn(await runWith({ siblings: "src/routes/*" }), LOOSE)).toBeUndefined();
  });

  it("reports every file at the parent when nothing is named as assembling the group", async () => {
    const report = await runWith({ siblings: "src/routes/*", wiring: [] });

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toEqual([
      join(ROOT, "src/routes/.rc.ts"),
      join(ROOT, "src/routes/index.ts"),
      join(ROOT, "src/routes/root-util.ts"),
    ]);
  });

  it("reads a dot-named file sitting there like any other, rather than overlooking it", async () => {
    const report = await runWith({ siblings: "src/routes/*", wiring: ["**/index.ts"] });

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toContain(
      join(ROOT, "src/routes/.rc.ts"),
    );
  });

  it("lets a wildcard in `wiring` cover that file too, as the same wildcard covers the rest", async () => {
    expect(findingsIn(await runWith({ siblings: "src/routes/*", wiring: ["**/*.ts"] }), LOOSE)).toEqual([]);
  });

  it("names the pattern whose parent it is sitting in, so the reader knows which rule spoke", async () => {
    expect(messagesIn(await runWith({ siblings: "src/routes/*", wiring: [] }), LOOSE)).toContain(
      "sits beside the siblings `src/routes/*` rather than in one of them",
    );
  });

  it("excuses the file that assembles the siblings, and only that one", async () => {
    const report = await runWith({ siblings: "src/routes/*", wiring: ["**/index.ts"] });

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toEqual([
      join(ROOT, "src/routes/.rc.ts"),
      join(ROOT, "src/routes/root-util.ts"),
    ]);
  });

  it("takes a pattern, so the convention covers the files following it and the ones added later", async () => {
    const named = messagesIn(
      await runWith({ siblings: "src/routes/*", wiring: ["src/routes/index.ts"] }),
      LOOSE,
    );
    const convention = messagesIn(await runWith({ siblings: "src/routes/*", wiring: ["**/index.*"] }), LOOSE);

    expect(convention).toEqual(named);
  });

  it("says nothing about a file inside a sibling, which is where files are meant to be", async () => {
    const report = await runWith({ siblings: "src/routes/*", wiring: [] });

    expect(
      findingsIn(report, LOOSE)
        .map((finding) => finding.file)
        .join(),
    ).not.toContain("page.ts");
  });

  it("reads only the group's own parent, so a file a level above was never being kept apart", async () => {
    const report = await runWith({ siblings: "src/routes/*/*", wiring: [] });

    expect(
      findingsIn(report, LOOSE)
        .map((finding) => finding.file)
        .join(),
    ).not.toContain("routes/index.ts");
  });

  it("leaves a directory that holds no group alone, since its files sit beside no sibling", async () => {
    const deeper = await runWith({ siblings: "src/routes/*/*", wiring: [] });
    const reported = findingsIn(deeper, LOOSE).map((finding) => finding.file);

    expect(reported.join()).not.toContain("routes/a/");
    expect(reported.join()).not.toContain("routes/b/");
  });

  it("still reads the one directory that does hold a group, at that same depth", async () => {
    const deeper = await runWith({ siblings: "src/routes/*/*", wiring: [] });

    expect(findingsIn(deeper, LOOSE).map((finding) => finding.file)).toEqual([
      join(ROOT, "src/routes/c/loose.ts"),
    ]);
  });

  it("still reads a parent holding a single group, which the reaching claim only warns about", async () => {
    const report = await runWith({ siblings: "src/routes/c/*", wiring: [] });

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toEqual([
      join(ROOT, "src/routes/c/loose.ts"),
    ]);
    expect(messagesIn(report, CLAIM)).toEqual([
      "`src/routes/c/*` matches only deep, so it is keeping nothing apart yet",
    ]);
  });

  it("reports a loose file as an error, not a warning", async () => {
    const severities = findingsIn(await runWith({ siblings: "src/routes/*", wiring: [] }), LOOSE);

    expect(new Set(severities.map((finding) => finding.severity))).toEqual(new Set(["error"]));
  });

  it("tells the reader that parking an undecided file in the list is not the fix", async () => {
    const claim = claimIn(await runWith({ siblings: "src/routes/*", wiring: [] }), LOOSE);

    expect(claim?.guidance).toContain("because you have not decided where it belongs");
  });

  it("reads a member's `wiring` against the member's own directory, as it does `siblings`", async () => {
    const report = await reportForConfig(join(fixtureAt("member-isolate"), "trueup.config.ts"));

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toEqual([
      join(fixtureAt("member-isolate"), "apps/web/src/routes/stray.ts"),
    ]);
  });

  it("reads each parent against the groups under it, not against every group the rule matched", async () => {
    const report = await check({
      root: fixtureAt("many-routes"),
      zones: [{ name: "apps", patterns: ["apps/**"] }],
      isolate: [{ siblings: "apps/*/src/routes/*", wiring: [] }],
    });

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toEqual([
      join(fixtureAt("many-routes"), "apps/web/src/routes/index.ts"),
    ]);
  });

  it("reads only the group that said which files may sit beside it, where another stays silent", async () => {
    const report = await runWith({ siblings: "src/routes/c/*", wiring: [] }, { siblings: "src/routes/*" });

    expect(findingsIn(report, LOOSE).map((finding) => finding.file)).toEqual([
      join(ROOT, "src/routes/c/loose.ts"),
    ]);
  });

  it("leaves the sibling-reaching claim alone, since a loose file breaches no boundary", async () => {
    const loose = await runWith({ siblings: "src/routes/*", wiring: [] });

    expect(messagesIn(loose, CLAIM)).toEqual(messagesIn(await runWith({ siblings: "src/routes/*" }), CLAIM));
  });
});
