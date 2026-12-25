import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { runCli } from "../../../src/cli/main.ts";
import type { Report } from "../../../src/report/model.ts";
import { saidBy } from "../../support/explain.ts";
import { guardFor, verdictFrom } from "../../support/guard.ts";
import { git, wrote } from "../../support/repository.ts";

const rulebook = (allow: readonly string[]) => `export default {
  include: ["src"],
  zones: [
    { name: "engine", patterns: ["src/engine/**"] },
    { name: "domain", patterns: ["src/domain/**"] },
  ],
  boundaries: [{ from: "engine", allow: ${JSON.stringify(allow)} }],
};
`;

const RUNNER = "src/engine/runner.ts";
const CLEAN = 'export const run = (): string => "run";\n';
const REACHES_DOMAIN =
  'import { thing } from "../domain/thing.js";\n\nexport const run = (): string => thing;\n';

let BASE = "";
let MAIN = "";
let STRICT = "";
let LOOSE = "";
let BARE = "";
let TORN = "";
let WHOLE = "";
let INNER = "";
let SHELF = "";

const ANYTHING_GOES = 'export default { zones: [{ name: "any", patterns: ["**"] }] };\n';

const startRepositoryIn = (root: string): void => {
  mkdirSync(join(root, "src", "engine"), { recursive: true });
  mkdirSync(join(root, "src", "domain"));
  wrote(root, "trueup.config.ts", rulebook([]));
  wrote(root, RUNNER, CLEAN);
  wrote(root, "src/domain/thing.ts", 'export const thing = "thing";\n');
  git(root, "init", "-b", "main");
  git(root, "config", "user.email", "a@b.c");
  git(root, "config", "user.name", "t");
  git(root, "add", "-A");
  git(root, "commit", "-m", "first");
};

beforeAll(() => {
  // a hook's working directory is always physical, and tmpdir on macOS is a link
  BASE = realpathSync(mkdtempSync(join(tmpdir(), "trueup-worktrees-")));
  MAIN = join(BASE, "main");
  STRICT = join(BASE, "strict");
  LOOSE = join(BASE, "loose");
  BARE = join(BASE, "bare");
  TORN = join(BASE, "torn");
  WHOLE = join(BASE, "whole");
  INNER = join(MAIN, ".worktrees", "inner");
  SHELF = join(BASE, "shelf");

  startRepositoryIn(MAIN);
  git(MAIN, "worktree", "add", INNER, "-b", "inner");
  git(MAIN, "worktree", "add", STRICT, "-b", "strict");
  git(MAIN, "worktree", "add", LOOSE, "-b", "loose");
  git(MAIN, "worktree", "add", BARE, "-b", "bare");
  wrote(LOOSE, "trueup.config.ts", rulebook(["domain"]));
  rmSync(join(BARE, "trueup.config.ts"));
  symlinkSync(STRICT, join(BASE, "slot"));

  startRepositoryIn(TORN);
  git(TORN, "worktree", "add", WHOLE, "-b", "whole");
  wrote(TORN, "trueup.config.ts", `import "./gone.js";\n${rulebook([])}`);

  startRepositoryIn(join(SHELF, "repository"));
  mkdirSync(join(SHELF, "unruled", ".git"), { recursive: true });
  wrote(SHELF, "trueup.config.ts", ANYTHING_GOES);
  wrote(SHELF, "repository/src/engine/trueup.config.ts", ANYTHING_GOES);
});

const verdictOn = async (cwd: string, payload: unknown, project?: string): Promise<string> => {
  const { output } = await guardFor(cwd, project)(payload);
  return output === "" ? "allowed" : JSON.parse(output).hookSpecificOutput.permissionDecision;
};

describe("guarding an edit in a sibling worktree", () => {
  it("refuses a write the worktree's own rulebook forbids, from a hook started in the main checkout", async () => {
    expect(await verdictFrom(MAIN)(join("..", "strict", RUNNER), REACHES_DOMAIN)).toBe("deny");
  });

  it("reaches the worktree through a link to it, as a slot directory gives one", async () => {
    expect(await verdictFrom(MAIN)(join("..", "slot", RUNNER), REACHES_DOMAIN)).toBe("deny");
    expect(await verdictFrom(MAIN)(join("..", "slot", "src/engine/added.ts"), REACHES_DOMAIN)).toBe("deny");
  });

  it("reviews an edit made through that link", async () => {
    wrote(STRICT, "src/engine/reviewed.ts", REACHES_DOMAIN);
    const { output } = await guardFor(MAIN)({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: join(BASE, "slot", "src/engine/reviewed.ts") },
    });
    rmSync(join(STRICT, "src/engine/reviewed.ts"));

    expect(JSON.parse(output).hookSpecificOutput.additionalContext).toContain("may not reach domain");
  });

  it("answers from a worktree that lies inside the main checkout", async () => {
    expect(await verdictFrom(MAIN)(join(".worktrees", "inner", RUNNER), REACHES_DOMAIN)).toBe("deny");
  });

  it("stays silent about a file outside every checkout, even while the rulebook cannot be read", async () => {
    expect(await verdictFrom(MAIN)(join("..", "note.ts"), REACHES_DOMAIN)).toBe("allowed");
    expect(await verdictFrom(TORN)(join("..", "note.ts"), REACHES_DOMAIN)).toBe("allowed");
  });

  it("lets through what the worktree's own rulebook allows, though the main checkout forbids it", async () => {
    expect(await verdictFrom(MAIN)(join("..", "loose", RUNNER), REACHES_DOMAIN)).toBe("allowed");
    expect(await verdictFrom(MAIN)(RUNNER, REACHES_DOMAIN)).toBe("deny");
  });

  it("refuses a Serena replacement from a server bound to the worktree its hook was started in", async () => {
    const payload = {
      tool_name: "mcp__serena-wt__replace_content",
      tool_input: { relative_path: RUNNER, mode: "literal", needle: CLEAN, repl: REACHES_DOMAIN },
    };

    expect(await verdictOn(STRICT, payload)).toBe("deny");
    expect(await verdictOn(STRICT, payload, MAIN), "in a session opened in the main checkout").toBe("deny");
    expect(await verdictOn(LOOSE, payload, MAIN), "never the same path in the main checkout").toBe("allowed");
  });

  const writing = (path: string, content: string) => ({
    tool_name: "Write",
    tool_input: { file_path: path, content },
  });

  const addingRulebookTo = (root: string) => writing(join(root, "trueup.config.ts"), rulebook(["domain"]));

  it("[unread-rulebook/own-root] answers from another repository's root, not from a rulebook above or below it", async () => {
    const repository = join(SHELF, "repository");
    const breaking = writing(join(repository, RUNNER), REACHES_DOMAIN);

    expect(await verdictOn(repository, breaking, MAIN)).toBe("deny");
    expect(await verdictOn(join(repository, "src", "engine"), breaking, MAIN)).toBe("deny");
  });

  it("[unread-rulebook/own-root] answers from the rulebook above a repository that has none", async () => {
    const baseline = writing(join(SHELF, "trueup.baseline.json"), "{}\n");

    expect(await verdictOn(join(SHELF, "unruled"), baseline)).toBe("ask");
  });

  it("[unread-rulebook/own-root] answers from a healthy worktree beside a main checkout that cannot be read", async () => {
    expect(await verdictFrom(TORN)(join("..", "whole", RUNNER), REACHES_DOMAIN)).toBe("deny");
    expect(await verdictOn(TORN, addingRulebookTo(WHOLE))).toBe("ask");
  });

  it("[unread-rulebook/new-held] asks about a rulebook put back into a worktree that lost its own", async () => {
    expect(await verdictOn(MAIN, addingRulebookTo(BARE))).toBe("ask");
  });
});

describe("a project that holds other checkouts of its own", () => {
  const PACKAGE = "packages/lib";
  let holder = "";

  beforeAll(() => {
    holder = join(BASE, "holder");
    const source = join(BASE, "source");
    startRepositoryIn(source);
    wrote(source, "trueup.config.ts", rulebook([]).replace('  include: ["src"],\n', ""));
    git(source, "commit", "-am", "as a package");

    startRepositoryIn(holder);
    wrote(
      holder,
      "trueup.config.ts",
      `export default {
  members: ["packages/*"],
  zones: [{ name: "app", patterns: ["src/**"] }],
  protect: ["CLAUDE.md"],
};
`,
    );
    git(holder, "-c", "protocol.file.allow=always", "submodule", "add", source, PACKAGE);
    git(holder, "commit", "-am", "second");
    git(holder, "worktree", "add", "inner", "-b", "holder-inner");
    wrote(join(holder, PACKAGE), RUNNER, REACHES_DOMAIN);
  });

  const filesFoundFrom = async (cwd: string): Promise<(string | null)[]> => {
    let output = "";
    await runCli({ cwd, argv: ["--json"], write: (line) => (output += line) });
    const report: Report = JSON.parse(output);
    return report.claims.flatMap((claim) => claim.findings.map((finding) => finding.file));
  };

  it("reads a submodule and skips a worktree, which has a check of its own", async () => {
    expect(await filesFoundFrom(holder)).toEqual([join(holder, PACKAGE, RUNNER)]);
    expect(await saidBy(holder, join("inner", RUNNER))).toContain("it sits in another git worktree");
  });

  it("answers for a worktree the check starts in, though the project around it cannot be read", async () => {
    const nested = join(TORN, "nested");
    git(TORN, "worktree", "add", nested, "-b", "nested");
    wrote(nested, RUNNER, REACHES_DOMAIN);

    expect(await filesFoundFrom(nested)).toEqual([join(nested, RUNNER)]);
  });

  it("holds its own protected files in a session opened inside the submodule", async () => {
    const instructions = { tool_name: "Write", tool_input: { file_path: join(holder, "CLAUDE.md"), content: "" } };

    expect(await verdictOn(join(holder, PACKAGE), instructions)).toBe("ask");
  });
});
