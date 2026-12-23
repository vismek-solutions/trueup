import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Project, projectFrom } from "./support/project.ts";

let project: Project;

beforeAll(() => {
  project = projectFrom("weak");
  project.runTests();
});

afterAll(() => project.discard());

const statusOf = (id: string) => project.claim(id)?.status;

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

  it("shows a claim as not run when its file loaded without declaring the test", () => {
    expect(statusOf("conditional")).toBe("not run");
  });

  it("[intents-checker/retried] shows a claim as unstable when its test needed a second try", () => {
    expect(statusOf("retried")).toBe("unstable");
  });

  it("[intents-checker/expected-failure] fails a claim whose test is marked to fail", () => {
    expect(statusOf("expected-failure")).toBe("fails");
  });

  it("[intents-checker/failing] fails a claim whose test fails, or whose hooks do", () => {
    expect(statusOf("failing")).toBe("fails");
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
    expect(statusOf("no-expect")).toBe("fails");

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

  it("never passes as a type test, which Vitest compiles and does not run", () => {
    const typed = projectFrom("clean");
    try {
      typed.write("tsconfig.json", '{ "extends": "../../../tsconfig.json", "include": ["test"], "exclude": [] }');
      typed.write("test/price.test-d.ts", 'import { it } from "vitest";\nit("[sample/clean] is typed", () => {});\n');
      typed.runTests("--typecheck.enabled");

      expect(typed.claim("clean")?.findings).toMatchObject([
        { title: "[sample/clean] adds the prices", status: "passes" },
        { title: "[sample/clean] is typed", status: "not run" },
      ]);
    } finally {
      typed.discard();
    }
  });
});
