import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { baselinePathIn, readBaseline, writeBaseline } from "../../../src/adapters/baseline-file.ts";
import { EXIT_BAD_USAGE, EXIT_CLEAN, EXIT_ERRORS } from "../../../src/cli/command.ts";
import { runCli } from "../../../src/cli/main.ts";
import { copyOfFixture, discard } from "../../support/fixtures.ts";

const FIXED = {
  claim: "every-import-respects-its-zone-boundary",
  file: "src/engine/fixed.ts",
  message: "a violation that was fixed long ago",
};

describe("removing baseline entries from the command line", () => {
  let project = "";
  let baseline = "";

  const runIn = async (argv: readonly string[]) => {
    let output = "";
    const code = await runCli({ cwd: project, argv, write: (line) => (output += `${line}\n`) });
    return { code, output };
  };

  const acceptedWith = async (...extra: readonly (typeof FIXED)[]) => {
    await runIn(["--update-baseline"]);
    const standing = readBaseline(baseline).entries;
    writeBaseline(baseline, { entries: [...extra, ...standing] });
    return standing;
  };

  beforeEach(() => {
    project = copyOfFixture("project");
    baseline = baselinePathIn(project);
  });

  afterEach(() => {
    discard(project);
  });

  it("removes what nothing reports any more and leaves a new violation failing", async () => {
    const standing = await acceptedWith(FIXED);
    writeFileSync(
      join(project, "src/engine/other.ts"),
      'import { thing } from "../domain/thing.js";\n\nexport const other = (): number => thing.length;\n',
    );

    const { code, output } = await runIn(["--prune-baseline"]);

    expect(code).toBe(EXIT_CLEAN);
    expect(output).toContain("removed 1 entry from trueup.baseline.json · 1 left");
    expect(output).toContain("src/engine/fixed.ts  a violation that was fixed long ago");
    expect(readBaseline(baseline).entries).toEqual(standing);

    const after = await runIn(["--dots"]);
    expect(after.code).toBe(EXIT_ERRORS);
    expect(after.output).toContain("src/engine/other.ts");
    expect(after.output).toContain("<baseline>1 known, 0 stale</baseline>");
  });

  it("leaves the file as it is when every entry is still needed, and never creates one", async () => {
    const none = await runIn(["--prune-baseline"]);
    expect(none.code).toBe(EXIT_CLEAN);
    expect(none.output).toContain("nothing to remove from trueup.baseline.json · 0 left");
    expect(existsSync(baseline)).toBe(false);

    await acceptedWith();
    const before = readFileSync(baseline, "utf8");
    expect((await runIn(["--prune-baseline"])).output).toContain("· 1 left");
    expect(readFileSync(baseline, "utf8")).toBe(before);
  });

  it("removes nothing when the run read no files, since every entry only looks old then", async () => {
    await acceptedWith(FIXED);
    const before = readFileSync(baseline, "utf8");
    for (const folder of ["src/engine", "src/domain"]) rmSync(join(project, folder), { recursive: true });

    const { code, output } = await runIn(["--prune-baseline"]);

    expect(code).toBe(EXIT_ERRORS);
    expect(output).toContain("nothing removed from trueup.baseline.json, because this run may have missed findings");
    expect(readFileSync(baseline, "utf8")).toBe(before);
  });

  it("refuses to accept and remove in one run", async () => {
    expect((await runIn(["--update-baseline", "--prune-baseline"])).code).toBe(EXIT_BAD_USAGE);
    expect(existsSync(baseline)).toBe(false);
  });
});
