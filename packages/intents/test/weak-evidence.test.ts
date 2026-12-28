import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Project, projectFrom } from "./support/project.ts";

let project: Project;

beforeAll(() => {
  project = projectFrom("weak");
  project.runTests();
});

afterAll(() => project.discard());

const statusOf = (id: string) => project.claim(id)?.status;

const TWO_PROJECTS = `import IntentsReporter from "../../../src/reporter.ts";
const project = (name, env) => ({
  test: { name, env, include: ["test/**/*.test.{js,ts,tsx}"], expect: { requireAssertions: true } },
});
export default {
  test: {
    projects: [project("loads", {}), project("breaks", { BREAKS: "yes" })],
    reporters: [new IntentsReporter({ outputFile: "results.json" })],
  },
};
`;

const BLOB_TOO = `import IntentsReporter from "../../../src/reporter.ts";
export default {
  test: {
    expect: { requireAssertions: true },
    reporters: ["blob", new IntentsReporter({ outputFile: "results.json" })],
  },
};
`;

const SWITCH_OFF = "vi.setConfig({ expect: { requireAssertions: false } });\n";

const findingsByTitle = (asked: Project) =>
  Object.fromEntries((asked.claim("clean")?.findings ?? []).map((finding) => [finding.title, finding]));

const LOADS_IN_ONE = `import { expect, it } from "vitest";
if (process.env.BREAKS === "yes") throw new Error("this file does not load here");
it("[sample/clean] adds the prices", () => expect(1).toBe(1));
`;

describe("evidence recorded by the real Vitest", () => {
  it("lets a claim pass when its test passed cleanly, beside every weaker one", () => {
    expect(statusOf("clean")).toBe("passes");
  });

  it("[intents-checker/skipped] shows a claim as not run when any of its tests was skipped", () => {
    expect(statusOf("skipped")).toBe("not run");
    expect(statusOf("partly-skipped")).toBe("not run");
  });

  it("[intents-checker/unloaded] shows a claim as not run when the file that carries it did not load", () => {
    expect(statusOf("unloaded")).toBe("not run");
    expect(project.claim("unloaded")?.findings).toMatchObject([
      { file: "test/unloaded.test.ts", says: expect.stringContaining("did not load") },
    ]);
  });

  it("[intents-checker/unloaded] shows a claim as not run when its file loaded in one Vitest project only", () => {
    const files = ["js", "ts", "tsx"].map((ending) => `test/price.test.${ending}`);
    const twice = projectFrom("clean");
    try {
      twice.write("two.config.ts", TWO_PROJECTS);
      for (const file of files) twice.write(file, LOADS_IN_ONE);
      twice.runTests("--config=two.config.ts");

      const claim = twice.claim("clean");
      const filesThat = (status: string) =>
        claim?.findings.flatMap((finding) => (finding.status === status ? [finding.file] : [])).toSorted();

      expect(claim?.status).toBe("not run");
      expect(filesThat("passes")).toEqual(files);
      expect(filesThat("not run")).toEqual(files);
    } finally {
      twice.discard();
    }
  });

  it("shows a claim as not run when its file loaded without declaring the test", () => {
    expect(project.claim("conditional")?.findings).toMatchObject([
      { status: "not run", fix: expect.stringContaining("or take the name out") },
    ]);
  });

  it("[intents-checker/retried] shows a claim as unstable when its test needed a second try", () => {
    expect(statusOf("retried")).toBe("unstable");
  });

  it("[intents-checker/expected-failure] fails a claim whose test is marked to fail, in a group or not", () => {
    expect(project.claim("expected-failure")?.findings).toMatchObject([{ status: "fails" }, { status: "fails" }]);
  });

  it("[intents-checker/failing] fails a claim whose test fails, on every try too, or whose hooks do", () => {
    expect(project.claim("failing")?.findings).toMatchObject([{ status: "fails" }, { status: "fails" }]);
    expect(statusOf("broken-hook")).toBe("fails");
  });

  it("gives each weak claim a reason of its own, and says what to do about it", () => {
    const weak = ["skipped", "retried", "expected-failure", "failing", "broken-hook", "unloaded"];
    const findings = [...weak, "conditional", "untested"].flatMap((id) => project.claim(id)?.findings ?? []);
    const reasons = new Set(findings.map(({ says }) => says).filter((says) => says !== ""));

    expect(reasons.size).toBe(weak.length + 2);
    expect(findings.filter(({ fix = "" }) => fix === "")).toEqual([]);
  });

  it("lists a claim nobody tested or signed without calling it a pass", () => {
    expect(project.claim("untested")).toMatchObject({ status: "no test", findings: [{ status: "no test" }] });
    expect(statusOf("judged")).toBe("not signed");
  });
});

describe("a test that never calls expect", () => {
  it("[intents-checker/no-expect] never passes, with requireAssertions on or off", () => {
    expect(project.claim("no-expect")?.findings).toMatchObject([
      { status: "fails", fix: expect.stringContaining("the error Vitest prints") },
    ]);

    const lax = projectFrom("weak");
    try {
      lax.runTests("--expect.requireAssertions=false");
      expect(lax.claim("no-expect")?.status).toBe("not run");
      expect(lax.claim("clean")?.findings).toMatchObject([
        {
          status: "not run",
          says: expect.stringContaining("requireAssertions"),
          fix: expect.stringContaining("test.expect.requireAssertions to true"),
        },
      ]);
    } finally {
      lax.discard();
    }
  });

  it("[intents-checker/no-expect] never passes when the test or its file switches requireAssertions off", () => {
    const switched = projectFrom("clean");
    try {
      switched.write("test/file.test.ts", `${SWITCH_OFF}it("[sample/clean] file", () => {});\n`);
      switched.write("test/body.test.ts", `it("[sample/clean] body", () => {\n${SWITCH_OFF}});\n`);
      switched.runTests("--globals");

      const off = { status: "not run", fix: expect.stringContaining("vi.setConfig") };
      expect(findingsByTitle(switched)).toMatchObject({
        "[sample/clean] adds the prices": { status: "passes" },
        "[sample/clean] file": off,
        "[sample/clean] body": off,
      });
    } finally {
      switched.discard();
    }
  });

  it("[intents-checker/no-expect] never passes in merged results that were recorded without the reporter", () => {
    const merged = projectFrom("clean");
    try {
      merged.runTests("--reporter=blob");
      merged.runTests("--merge-reports");
      expect(merged.claim("clean")?.findings).toMatchObject([
        { status: "not run", fix: expect.stringContaining("every run you merge") },
      ]);

      merged.write("both.config.ts", BLOB_TOO);
      merged.runTests("--config=both.config.ts");
      merged.runTests("--merge-reports");
      expect(merged.claim("clean")?.status).toBe("passes");
    } finally {
      merged.discard();
    }
  });

  it("never passes as a type test, which Vitest compiles and does not run", () => {
    const typed = projectFrom("clean");
    try {
      typed.write("tsconfig.json", '{ "extends": "../../../tsconfig.json", "include": ["test"], "exclude": [] }');
      typed.write("test/price.test-d.ts", 'import { it } from "vitest";\nit("[sample/clean] is typed", () => {});\n');
      typed.runTests("--typecheck.enabled");

      expect(findingsByTitle(typed)).toMatchObject({
        "[sample/clean] adds the prices": { status: "passes" },
        "[sample/clean] is typed": { status: "not run", says: expect.stringContaining("type test") },
      });
    } finally {
      typed.discard();
    }
  });
});
