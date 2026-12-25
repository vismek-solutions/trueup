import { describe, expect, it } from "vitest";
import { EXIT_BAD_USAGE, EXIT_CLEAN } from "../../../src/cli/command.ts";
import { runText } from "../../../src/cli/text/run.ts";
import { fixtureAt } from "../../support/fixtures.ts";

const TEXT = fixtureAt("guarded-text");
const PLAIN = fixtureAt("calibrated");
const COMMENTS = fixtureAt("guarded-comments");
const NO_TEXT = fixtureAt("project");

const capture = async (cwd: string, argv: readonly string[] = []) => {
  const lines: string[] = [];
  const code = await runText({ cwd, argv: ["calibrate", ...argv], write: (line) => lines.push(line) });
  return { code, output: lines.join("\n") };
};

describe("reporting what a project's own prose measures", () => {
  it("gives each measure its count, what the project's limit reports and what a percentile would report", async () => {
    const { output } = await capture(PLAIN);

    expect(output.split("\n")).toEqual([
      "calibration  docs/**/*.md",
      "",
      "sentence words                23 measured",
      "  at 8 (configured) 12 over",
      "  at 18 (p90) 2 over · at 19 (p95) 1 over · at 20 (p99) 0 over · at 20 (max) 0 over",
      "",
      "paragraph sentences           4 measured",
      "  at 10 (p90) 0 over · at 10 (p95) 0 over · at 10 (p99) 0 over · at 10 (max) 0 over",
      "",
      "inline code words             0 measured",
      "",
      "words with nothing to look at 2 measured",
      "  at 59 (p90) 0 over · at 59 (p95) 0 over · at 59 (p99) 0 over · at 59 (max) 0 over",
      "",
      "A limit taken from a percentile of your own writing is one you can defend.",
      "No study establishes a length threshold, so a number from a style guide has nothing behind it.",
    ]);
  });

  it("measures the comments a rulebook asks for, and leaves out what has no limit and nothing to measure", async () => {
    const { output } = await capture(COMMENTS);

    expect(output.split("\n").slice(1, -3)).toEqual([
      "",
      "sentence words                3 measured",
      "  at 12 (configured) 1 over",
      "  at 16 (p90) 0 over · at 16 (p95) 0 over · at 16 (p99) 0 over · at 16 (max) 0 over",
      "",
      "paragraph sentences           3 measured",
      "  at 2 (configured) 0 over",
      "  at 1 (p90) 0 over · at 1 (p95) 0 over · at 1 (p99) 0 over · at 1 (max) 0 over",
    ]);
  });

  it("says what the configured limit reports, which is what the claim reports", async () => {
    const { output } = await capture(TEXT);

    expect(output).toContain("at 12 (configured) 4 over");
  });

  it("says a rulebook with no text section has nothing to calibrate", async () => {
    const { code, output } = await capture(NO_TEXT);

    expect(code).toBe(EXIT_CLEAN);
    expect(output).toBe("this rulebook declares no text section, so there is nothing to calibrate");
  });

  it("refuses an argument it does not know", async () => {
    const { code, output } = await capture(TEXT, ["--everything"]);

    expect(code).toBe(EXIT_BAD_USAGE);
    expect(output).toContain("unrecognised: --everything");
  });
});
