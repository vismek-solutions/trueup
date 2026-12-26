import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findingsOf, reasonOf } from "../support/report.ts";
import {
  DEFAULT_FALLOW_CATEGORIES,
  FALLOW_CATEGORIES,
  fallowRunner,
  type FallowDuplicationOptions,
} from "../../src/adapters/fallow-runner.ts";
import type { RunnerFinding, RunnerOutcome } from "../../src/ports/runner.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "fixtures", "project");
const TOOL = join(HERE, "..", "fixtures", "fake-tool", "tool.mjs");

const runWith = (mode: string, categories?: readonly string[]): Promise<RunnerOutcome> =>
  fallowRunner({
    command: ["node", TOOL, mode],
    ...(categories === undefined ? {} : { categories }),
  }).run(ROOT);

const runDupes = (mode: string, duplication: FallowDuplicationOptions = {}): Promise<RunnerOutcome> =>
  fallowRunner({ command: ["node", TOOL, mode], categories: ["unused_exports"], duplication }).run(ROOT);

const explainedBy = (mode: string, rule: string): string =>
  `Run \`node ${TOOL} ${mode} explain ${rule}\` to read about the rule.`;

const clonesOf = (outcome: RunnerOutcome): readonly RunnerFinding[] =>
  findingsOf(outcome).filter((finding) => finding.category === "code_duplication");

describe("reading a delegated tool's output", () => {
  it("reports a finding per entry in a requested category, and none from another", async () => {
    const outcome = await runWith("ok", ["unused_exports"]);
    expect(outcome.kind).toBe("findings");
    expect(outcome.kind === "findings" && outcome.findings).toEqual([
      {
        category: "unused_exports",
        message: "unused exports: run",
        file: join(ROOT, "src/engine/runner.ts"),
        start: 58,
        severity: "error",
        explained: explainedBy("ok", "unused-exports"),
      },
    ]);
  });

  it("turns the reported line and column into an offset landing on the named symbol", async () => {
    const outcome = await runWith("ok", ["unused_exports"]);
    const start = outcome.kind === "findings" ? (outcome.findings[0]?.start ?? 0) : 0;
    const source = readFileSync(join(ROOT, "src/engine/runner.ts"), "utf8");

    expect(source.slice(start, start + 3)).toBe("run");
  });

  it("starts the tool in the project root, whichever folder the run began in", async () => {
    const command = ["node", "../fake-tool/tool.mjs", "ok"];
    const outcome = await fallowRunner({ command, categories: ["unused_exports"] }).run(ROOT);
    expect(findingsOf(outcome)).toHaveLength(1);
  });

  it("gives every finding shape fallow prints a file and the subject it is about", async () => {
    const found = async (category: string) =>
      findingsOf(await runWith("ok", [category])).map(({ message, file, start }) => ({ message, file, start }));
    const runner = join(ROOT, "src/engine/runner.ts");
    const thing = join(ROOT, "src/domain/thing.ts");

    expect(await found("circular_dependencies"), "a cycle, from its files").toEqual([
      {
        message: "circular dependencies: src/engine/runner.ts -> src/domain/thing.ts",
        file: runner,
        start: 9,
      },
      {
        message: "circular dependencies: src/domain/thing.ts -> src/engine/runner.ts",
        file: thing,
        start: 13,
      },
    ]);
    expect(await found("duplicate_exports"), "a duplicate export, from its locations").toEqual([
      { message: "duplicate exports: thing, also at src/engine/runner.ts:3", file: thing, start: 13 },
    ]);
    expect(await found("unused_dependencies"), "a dependency, by its package").toEqual([
      { message: "unused dependencies: left-pad", file: join(ROOT, "package.json"), start: null },
    ]);
    expect(await found("unlisted_dependencies"), "an unlisted dependency, at its import").toEqual([
      { message: "unlisted dependencies: chalk", file: runner, start: 0 },
    ]);
    expect(await found("unused_enum_members"), "a member, under its parent").toEqual([
      { message: "unused enum members: Color.Blue", file: thing, start: 13 },
    ]);
    expect(await found("mixed_client_server_barrels"), "a file alone, without repeating its path").toEqual([
      { message: "mixed client server barrels", file: thing, start: 0 },
    ]);
  });

  it("keeps the severity fallow gave each finding, unless the runner was given one", async () => {
    const severities = async (severity?: "error") =>
      findingsOf(
        await fallowRunner({
          command: ["node", TOOL, "ok"],
          categories: ["unused_exports", "unused_dependencies"],
          severity,
        }).run(ROOT),
      ).map((finding) => finding.severity);

    expect(await severities(), "fallow's own").toEqual(["error", "warning"]);
    expect(await severities("error"), "the runner's").toEqual(["error", "error"]);
  });

  it("names the category alone when the entry names no subject to hang it on", async () => {
    expect(findingsOf(await runWith("ok", ["a_category_fallow_added"]))).toEqual([
      {
        category: "a_category_fallow_added",
        message: "a category fallow added",
        file: null,
        start: null,
        severity: "error",
      },
    ]);
  });

  it("places nothing when the entry names a line but no file, and nothing when it names neither", async () => {
    expect(findingsOf(await runWith("ok", ["unused_types"]))).toEqual([
      {
        category: "unused_types",
        message: "unused types: Placeless",
        file: null,
        start: null,
        severity: "error",
        explained: explainedBy("ok", "unused-types"),
      },
      {
        category: "unused_types",
        message: "unused types: Lineless",
        file: join(ROOT, "src/engine/runner.ts"),
        start: null,
        severity: "error",
        explained: explainedBy("ok", "unused-types"),
      },
    ]);
  });
});

describe("reading a delegated tool's duplicate code", () => {
  it("reports every copy, each naming the others rather than the group", async () => {
    expect(clonesOf(await runDupes("named"))).toEqual([
      {
        category: "code_duplication",
        message: "7 lines written the same way at src/domain/thing.ts:1",
        file: join(ROOT, "src/engine/runner.ts"),
        start: 58,
        severity: "error",
        group: "a-fingerprint",
        explained: explainedBy("named", "code-duplication"),
      },
      {
        category: "code_duplication",
        message: "7 lines written the same way at src/engine/runner.ts:3",
        file: join(ROOT, "src/domain/thing.ts"),
        start: 1,
        severity: "error",
        group: "a-fingerprint",
        explained: explainedBy("named", "code-duplication"),
      },
    ]);
  });

  it("keys the copies together by the tool's fingerprint, so one problem stays one problem", async () => {
    expect(clonesOf(await runDupes("named")).map((finding) => finding.group)).toEqual([
      "a-fingerprint",
      "a-fingerprint",
    ]);
  });

  it("keys them by where they are when the tool named no fingerprint", async () => {
    expect(clonesOf(await runDupes("unnamed")).map((finding) => finding.group)).toEqual([
      "src/engine/runner.ts:3|src/domain/thing.ts:1",
      "src/engine/runner.ts:3|src/domain/thing.ts:1",
    ]);
  });

  it("drops a group whose copies it cannot place, rather than reporting one that names nowhere", async () => {
    expect(clonesOf(await runDupes("partial"))).toEqual([]);
    expect(findingsOf(await runDupes("partial"))).toHaveLength(1);
  });

  it("drops a group where every copy is missing a line, not only one missing a file", async () => {
    expect(clonesOf(await runDupes("unplaceable"))).toEqual([]);
  });

  it("drops a group that carries no copies at all", async () => {
    expect(clonesOf(await runDupes("no-instances"))).toEqual([]);
  });

  it("keeps the copies it can place in a group where some copy it cannot", async () => {
    expect(clonesOf(await runDupes("mixed")).map((finding) => finding.file)).toEqual([
      join(ROOT, "src/engine/runner.ts"),
      join(ROOT, "src/domain/thing.ts"),
      join(ROOT, "src/engine/other.ts"),
    ]);
    expect(findingsOf(await runDupes("mixed"))).toHaveLength(4);
  });

  it("names only the copies it could place, separated so they can be told apart", async () => {
    expect(clonesOf(await runDupes("mixed"))[0]?.message).toBe(
      "5 lines written the same way at src/domain/thing.ts:1 · src/engine/other.ts:2",
    );
  });

  it("leaves the other categories alone", async () => {
    expect(findingsOf(await runDupes("named")).map((finding) => finding.category)).toEqual([
      "unused_exports",
      "code_duplication",
      "code_duplication",
    ]);
  });

  it("reports no duplicates when none were asked for, even though the tool sent them", async () => {
    const outcome = await fallowRunner({
      command: ["node", TOOL, "named"],
      categories: ["unused_exports"],
    }).run(ROOT);

    expect(clonesOf(outcome)).toEqual([]);
  });

  it("asks the tool for the duplication settings it was given", async () => {
    const outcome = await fallowRunner({
      command: ["node", TOOL, "argv"],
      categories: ["unused_exports"],
      duplication: { mode: "weak", minLines: 5, minTokens: 30 },
    }).run(ROOT);

    expect(findingsOf(outcome).map((finding) => finding.message)).toEqual([
      "unused exports: --root",
      `unused exports: ${ROOT}`,
      "unused exports: --format",
      "unused exports: json",
      "unused exports: --quiet",
      "unused exports: --dupes-mode",
      "unused exports: weak",
      "unused exports: --dupes-min-lines",
      "unused exports: 5",
      "unused exports: --dupes-min-tokens",
      "unused exports: 30",
    ]);
  });

  it("asks for no duplication settings when it was given none of them", async () => {
    const outcome = await fallowRunner({
      command: ["node", TOOL, "argv"],
      categories: ["unused_exports"],
      duplication: {},
    }).run(ROOT);

    expect(findingsOf(outcome).map((finding) => finding.message)).toEqual([
      "unused exports: --root",
      `unused exports: ${ROOT}`,
      "unused exports: --format",
      "unused exports: json",
      "unused exports: --quiet",
    ]);
  });

  it("asks for no duplication settings at all when duplication was never mentioned", async () => {
    const outcome = await fallowRunner({
      command: ["node", TOOL, "argv"],
      categories: ["unused_exports"],
    }).run(ROOT);

    expect(findingsOf(outcome).map((finding) => finding.message)).toEqual([
      "unused exports: --root",
      `unused exports: ${ROOT}`,
      "unused exports: --format",
      "unused exports: json",
      "unused exports: --quiet",
    ]);
  });

  it("asks for nothing it was not given", async () => {
    const outcome = await fallowRunner({
      command: ["node", TOOL, "argv"],
      categories: ["unused_exports"],
      duplication: { mode: "strict" },
    }).run(ROOT);

    const asked = findingsOf(outcome).map((finding) => finding.message);

    expect(asked).toContain("unused exports: strict");
    expect(asked.join(" ")).not.toContain("min-lines");
    expect(asked.join(" ")).not.toContain("min-tokens");
  });
});

describe("refusing to trust a delegated tool", () => {
  it("fails when duplication was asked for and the output carried no clone groups", async () => {
    expect(reasonOf(await runDupes("no-clone-groups"))).toContain("no clone groups");
  });

  it("fails when duplication was asked for and the output carried no dupes section at all", async () => {
    expect(reasonOf(await runDupes("ok"))).toContain("no clone groups");
  });

  it("fails when the dupes section is there but empty of meaning", async () => {
    expect(reasonOf(await runDupes("null-dupes"))).toContain("no clone groups");
  });

  it("fails when the tool would not say which of its own rules are on", async () => {
    expect(reasonOf(await runWith("config-silent", ["unused_exports"]))).toContain(
      "severities were unreadable",
    );
  });

  it("asks for every category it knows when it was given none, and says which is missing", async () => {
    expect(reasonOf(await runWith("ok"))).toContain("unused_files");
  });

  it("carries the name a delegated tool's findings are reported under, and never repairs a file", () => {
    expect(fallowRunner().name).toBe("fallow");
    expect(fallowRunner().repair).toBeUndefined();
  });

  it("reads the check schemas it was written against and fails on any other", async () => {
    const thirteen = await runWith("ok", ["unused_exports"]);
    const nine = await runWith("schema-9", ["unused_exports"]);
    expect(findingsOf(nine), "schema 9").toMatchObject([{ message: "unused exports: run", start: 58 }]);
    expect(findingsOf(thirteen), "schema 13").toHaveLength(1);
    expect(reasonOf(await runWith("old-schema"))).toContain(
      "check schema 1 is not one of the expected 9, 10, 11, 12, 13",
    );
  });

  it("fails when the output carries no check section", async () => {
    expect(reasonOf(await runWith("no-check"))).toContain("no check section");
  });

  it("fails when the output is not JSON", async () => {
    expect(reasonOf(await runWith("not-json"))).toContain("not JSON");
  });

  it("fails on a category the tool never reported, rather than reading it as empty", async () => {
    expect(reasonOf(await runWith("ok", ["unused_exports", "no_such_category"]))).toContain(
      "no_such_category",
    );
  });

  it("fails on a category whose rule the tool has switched off, which would report nothing forever", async () => {
    const reason = reasonOf(await runWith("rule-off", ["unused_exports"]));

    expect(reason).toContain("unused-exports");
    expect(reason).toContain("can never report");
    expect(reason).toContain("Turn them on in fallow, or drop the category from the runner");
  });

  it("names every switched-off rule apart, rather than running them into one word", async () => {
    const reason = reasonOf(await runWith("rules-off", ["unused_exports", "unused_types"]));

    expect(reason).toContain("unused-exports, unused-types");
  });

  it("lets a category through when its rule is live", async () => {
    expect((await runWith("ok", ["unused_exports"])).kind).toBe("findings");
  });

  it("fails when the tool will not say which of its rules are on", async () => {
    expect(reasonOf(await runWith("no-rules", ["unused_exports"]))).toContain("severities were unreadable");
  });

  it("fails when the tool printed nothing", async () => {
    expect(reasonOf(await runWith("silent"))).toContain("no output");
  });

  it("fails when the command does not exist", async () => {
    const outcome = await fallowRunner({ command: ["definitely-not-a-real-binary-xyz"] }).run(ROOT);
    expect(outcome.kind).toBe("failed");
  });

  it("fails when no command was configured at all", async () => {
    expect(reasonOf(await fallowRunner({ command: [] }).run(ROOT))).toContain("no command");
  });
});

describe("the categories it asks for when the project names none", () => {
  it("leaves out one whose rule fallow ships off, which would fail every run out of the box", () => {
    expect(DEFAULT_FALLOW_CATEGORIES).not.toContain("private_type_leaks");
  });

  it("still offers it, for a project that turned that rule on in fallow", () => {
    expect(FALLOW_CATEGORIES).toContain("private_type_leaks");
  });

  it("asks for every other category it knows how to read, so none is dropped unnoticed", () => {
    expect(DEFAULT_FALLOW_CATEGORIES).toEqual(
      FALLOW_CATEGORIES.filter((category) => category !== "private_type_leaks"),
    );
  });
});
