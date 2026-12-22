import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fixtureAt, nowhere } from "../support/fixtures.ts";

const SPLIT = fixtureAt("split-rulebook");
const VIOLATING = fixtureAt("violating");
const TYPELESS = fixtureAt("typeless-package");
const BIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "bin", "trueup.js");

// vitest resolves `./x.js` to `./x.ts` itself, so only a real node process can tell whether the
// loader fallback these tests are about is present at all
const underNode = (cwd: string): { readonly said: string; readonly status: number | null } => {
  const run = spawnSync(process.execPath, [BIN, "--json"], { cwd, encoding: "utf8" });
  return { said: `${run.stdout}${run.stderr}`, status: run.status };
};

describe("a rulebook split across files, read by node rather than by the test runner", () => {
  it("resolves a sibling written the way TypeScript says to write it", () => {
    expect(underNode(SPLIT).said).toContain("from-a-sibling-file");
  });

  it("resolves one whose specifier names an emitted module too", () => {
    expect(underNode(SPLIT).said).toContain("from-an-emitted-module");
  });

  it("runs those rules rather than loading the sibling and dropping them", () => {
    expect(underNode(SPLIT).status).toBe(0);
  });
});

describe("a rulebook named with --config, from a directory holding none", () => {
  const RUNNER = join(VIOLATING, "src", "engine", "runner.ts");
  const told = (cwd: string, argv: readonly string[], input = ""): string =>
    spawnSync(process.execPath, [BIN, ...argv, `--config=${join(VIOLATING, "trueup.config.ts")}`], {
      cwd,
      input,
      encoding: "utf8",
    }).stdout;

  it("is read by every command that reads a rulebook, the guard included", async () => {
    const write = JSON.stringify({
      tool_name: "Write",
      tool_input: { file_path: RUNNER, content: 'import { thing } from "../domain/thing.js";\nexport const run = () => thing;\n' },
    });

    const rewrite = JSON.stringify({
      tool_name: "Write",
      tool_input: { file_path: join(VIOLATING, "trueup.config.ts"), content: "" },
    });

    const [asked, activated, instructions, explained, judged] = await nowhere((cwd) =>
      Promise.resolve([
        told(cwd, ["guard"], rewrite),
        told(cwd, ["activate"]),
        told(cwd, ["agent-instructions"]),
        told(cwd, ["explain", RUNNER]),
        told(cwd, ["guard"], write),
      ]),
    );

    expect(activated).toContain("engine");
    expect(instructions).toContain("Zones: engine, domain");
    expect(explained).toContain("engine");
    expect(judged).toContain('"permissionDecision":"deny"');
    expect(asked, "the named rulebook is protected too").toContain('"permissionDecision":"ask"');
  });
});

describe("the guard in a session that has left the project it was opened in", () => {
  it("[unread-rulebook/own-root] still answers from the project, which Claude Code names in a variable", async () => {
    const payload = { tool_name: "Write", tool_input: { file_path: join(VIOLATING, "trueup.config.ts"), content: "" } };
    const { stdout } = await nowhere((cwd) =>
      Promise.resolve(
        spawnSync(process.execPath, [BIN, "guard"], {
          cwd,
          input: JSON.stringify(payload),
          env: { ...process.env, CLAUDE_PROJECT_DIR: VIOLATING },
          encoding: "utf8",
        }),
      ),
    );

    expect(stdout).toContain('"permissionDecision":"ask"');
  });
});

describe("a rulebook in a package that declares no module type", () => {
  it("reads it without node warning the project about how it had to be parsed", () => {
    expect(underNode(TYPELESS).said).not.toContain("MODULE_TYPELESS_PACKAGE_JSON");
  });

  it("still reads the rulebook, rather than buying quiet by refusing it", () => {
    expect(underNode(TYPELESS).status).toBe(0);
  });
});
