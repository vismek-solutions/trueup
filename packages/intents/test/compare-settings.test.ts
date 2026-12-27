import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Project, projectFrom } from "./support/project.ts";

const INTENT = ".intents/sample.yaml";
const SETTINGS = "vitest.config.ts";
const LINES = ["export default {", "test: {", "globals: true,", "},", "};"];

let project: Project;

beforeEach(() => {
  project = projectFrom("clean");
  project.write(SETTINGS, LINES.join("\n"));
  project.commit();
});

afterEach(() => project.discard());

const isReported = (file: string, ...lines: readonly string[]): void => {
  const { exit, said } = project.ask("compare", "--since=HEAD");
  expect(exit).toBe(1);
  expect(said).toContain(
    [`error  ${file}`, "this file is not the same, and Vitest can take its settings from it", ...lines].join("\n       ").concat("\n\n"),
  );
};

describe("comparing the Vitest settings with an earlier commit", () => {
  it("[kept-promises/settings-changed] is an error when a settings file changes, unless there was no claim yet", () => {
    for (const file of ["vite.config.mts", "apps/shop/vitest.unit.config.js", "vitest.config.json"]) {
      project.write(file, "{}\n");
      isReported(file, "now: {}");
    }
    project.git("rm", "--cached", "--quiet", SETTINGS);
    expect(project.ask("compare", "--since=HEAD").said.split(`error  ${SETTINGS}`)).toHaveLength(2);

    project.remove(INTENT);
    project.commit();
    project.git("checkout", "--quiet", "HEAD~1", "--", INTENT);
    project.write(SETTINGS, "export default {};\n");
    expect(project.ask("compare", "--since=HEAD")).toMatchObject({
      exit: 0,
      said: expect.not.stringContaining(SETTINGS),
    });
  });

  it("[kept-promises/settings-changed] shows the lines that are gone and the new ones, and counts equal lines", () => {
    project.write(SETTINGS, LINES.join("\n").replace("globals: true,", "  globals: false,\n\nexpect: {\n},"));
    isReported(SETTINGS, "was: globals: true,", "now: globals: false,", "now: expect: {", "now: },");

    project.remove(SETTINGS);
    isReported(SETTINGS, ...LINES.map((line) => `was: ${line}`));

    project.write(SETTINGS, LINES.toReversed().join("\n\n"));
    isReported(SETTINGS, "no line is new or gone, so only their order, the space around them or the file's permissions changed");
  });
});
