import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discard } from "../../support/fixtures.ts";
import { guardFor } from "../../support/guard.ts";
import { git, wrote } from "../../support/repository.ts";

const ROOT_RULEBOOK = `export default {
  members: ["packages/*"],
  protect: ["CLAUDE.md", ".claude/rules/**"],
};
`;

const sparing = (except: readonly string[]): string =>
  ROOT_RULEBOOK.replace(/protect: (.*),/, `protect: { paths: $1, except: ${JSON.stringify(except)} },`);

const PACKAGE_RULEBOOK = 'export default { zones: [{ name: "engine", patterns: ["src/**"] }] };\n';

const HOOKED = '{ "hooks": { "PreToolUse": [{ "matcher": "Bash", "hooks": [] }] } }';

let HOME = "";
let PROJECT = "";

const inProject = (path: string): string => resolve(PROJECT, path);
const textOf = (path: string): string => readFileSync(inProject(path), "utf8");

const put = (path: string, text: string): void => wrote(PROJECT, path, text);

const running = (command: string): void => {
  spawnSync("sh", ["-c", command], { cwd: PROJECT });
};

const COMMIT = "git -c user.name=t -c user.email=t@t.test commit --quiet --all --message";

const startRepository = (): void =>
  running(`git init --quiet --initial-branch=main; git add --all; ${COMMIT} first`);

interface Answered {
  readonly systemMessage?: string;
  readonly additional_context?: string;
  readonly hookSpecificOutput?: { readonly hookEventName: string; readonly additionalContext: string };
}

const SESSION = { session_id: "one", tool_name: "Bash", tool_use_id: "t1" };

const payloadOf = (event: string, extra: object = {}): object => ({
  ...SESSION,
  hook_event_name: event,
  tool_input: { command: "any" },
  ...extra,
});

const at = async (event: string, extra: object = {}): Promise<Answered> => {
  const { code, output } = await guardFor(PROJECT, PROJECT)(payloadOf(event, extra));
  expect(code).toBe(0);
  return output === "" ? {} : JSON.parse(output);
};

const SILENT: Answered = {};

const afterRunning = async (command: string, extra: object = {}): Promise<Answered> => {
  expect(await at("PreToolUse", extra)).toEqual(SILENT);
  running(command);
  return at("PostToolUse", extra);
};

const linesOf = ({ systemMessage = "" }: Answered): string[] =>
  systemMessage
    .split("\n")
    .filter((line) => line.startsWith("  "))
    .map((line) => line.trim().replace(/ +/, " "));

beforeEach(() => {
  HOME = realpathSync(mkdtempSync(join(tmpdir(), "trueup-commands-")));
  PROJECT = join(HOME, "project");
  mkdirSync(join(HOME, "tmp"));
  vi.stubEnv("TMPDIR", join(HOME, "tmp"));

  put("trueup.config.ts", ROOT_RULEBOOK);
  put("packages/lib/trueup.config.ts", PACKAGE_RULEBOOK);
  put("packages/app/trueup.config.ts", PACKAGE_RULEBOOK);
  put("CLAUDE.md", "# Rules\n");
  put(".claude/rules/style.md", "# Style\n");
  put("notes.md", "# Notes\n");
});

afterEach(() => {
  vi.unstubAllEnvs();
  discard(HOME);
});

describe("a shell command that touches a protected file", () => {
  it("[shell-changes/user-told] shows the user every file it changed, added or removed", async () => {
    const answer = await afterRunning(
      "echo '//' >> trueup.config.ts; rm CLAUDE.md; echo '{}' > trueup.baseline.json; echo new > .claude/rules/new.md; mv .claude/rules/style.md .claude/rules/other.md; echo '//' >> packages/lib/trueup.config.ts; echo x > notes.md",
    );

    expect(linesOf(answer)).toEqual([
      "added .claude/rules/new.md",
      "added .claude/rules/other.md",
      "removed .claude/rules/style.md",
      "removed CLAUDE.md",
      "changed packages/lib/trueup.config.ts",
      "added trueup.baseline.json",
      "changed trueup.config.ts",
    ]);
    expect(answer.hookSpecificOutput?.hookEventName).toBe("PostToolUse");
  });

  it("[shell-changes/user-told] shows a rule file that a trueup.yaml names or a file it imports, changed or newly written", async () => {
    discard(inProject("trueup.config.ts"));
    const rules = [{ use: "./rules/held.ts" }, { use: "./rules/new.ts" }];
    put("trueup.yaml", JSON.stringify({ format: 1, members: ["packages/*"], rules }));
    put("rules/held.ts", 'import "./helper.ts";\n');
    put("rules/helper.ts", "export {};\n");

    const answer = await afterRunning("echo '//' >> rules/held.ts; echo '//' >> rules/helper.ts; echo '//' > rules/new.ts; echo x > rules/free.ts");

    expect(linesOf(answer)).toEqual([
      "changed rules/held.ts",
      "changed rules/helper.ts",
      "added rules/new.ts",
    ]);
  });

  it("[shell-changes/user-told] shows it when the rules themselves are gone, broken or loosened", async () => {
    expect(linesOf(await afterRunning("echo 'export default {' > trueup.config.ts"))).toEqual(["changed trueup.config.ts"]);
    expect(linesOf(await afterRunning("mv trueup.config.ts trueup.config.mjs"))).toEqual([
      "added trueup.config.mjs",
      "removed trueup.config.ts",
    ]);
    expect(linesOf(await afterRunning("rm trueup.config.mjs"))).toEqual(["removed trueup.config.mjs"]);
    expect(linesOf(await afterRunning("echo 'export default {};' > trueup.config.js")), "no root to name it from").toEqual([
      `added ${inProject("trueup.config.js")}`,
    ]);
    expect(linesOf(await afterRunning("echo 'export default {};' > ../trueup.config.ts")), "above the project").toEqual([
      `added ${inProject("../trueup.config.ts")}`,
    ]);
  });

  it("[shell-changes/user-told] shows a listed file whose folder is removed, or whose place a folder takes", async () => {
    expect(linesOf(await afterRunning("rm -r .claude; rm CLAUDE.md; mkdir CLAUDE.md"))).toEqual([
      "removed .claude/rules/style.md",
      "changed CLAUDE.md",
    ]);
    expect(linesOf(await afterRunning("mkdir -p .claude/rules; echo x > .claude/rules/new.md"))).toEqual([
      "added .claude/rules/new.md",
    ]);
  });

  it("[shell-changes/user-told] shows it when the settings no longer run the guard", async () => {
    put(".claude/settings.json", HOOKED);
    put("packages/lib/.claude/settings.json", HOOKED);

    expect(
      linesOf(await afterRunning("echo '{}' > .claude/settings.json; rm -r packages/lib/.claude")),
    ).toEqual(["changed .claude/settings.json", "changed packages/lib/.claude/settings.json"]);
    expect(
      linesOf(await afterRunning(`echo '{ "disableAllHooks": true }' > .claude/settings.local.json`)),
    ).toEqual(["changed .claude/settings.local.json"]);
  });

  it("[shell-changes/user-told] shows a baseline that changed, unless the command only took entries out of it", async () => {
    const held = (...all: string[]) => JSON.stringify({ entries: all.map((message) => ({ claim: "any", file: null, message })) });
    const afterHolding = (text: string) => afterRunning(`printf '%s' '${text}' > trueup.baseline.json`);
    const TOLD = ["changed trueup.baseline.json"];
    put("trueup.baseline.json", held("a", "a", "b", "c"));
    expect(await afterHolding(held("b", "a", "c")), "one of two equal entries").toEqual(SILENT);
    expect(linesOf(await afterHolding(held("b", "a", "a"))), "an entry more, another gone").toEqual(TOLD);
    expect(linesOf(await afterHolding(held("b", "d"))), "fewer, one of them new").toEqual(TOLD);
    expect(linesOf(await afterHolding(`${held("b", "d")} `)), "no entry gone").toEqual(TOLD);
    expect(linesOf(await afterRunning(`echo '${held("b")}' > trueup.baseline.json; rm CLAUDE.md`))).toEqual(["removed CLAUDE.md"]);
    expect(await afterHolding(held()), "the last one").toEqual(SILENT);
    expect(linesOf(await afterHolding("{")), "nothing can be read from it").toEqual(TOLD);
    expect(linesOf(await afterHolding(held()))).toEqual(TOLD);
    expect(linesOf(await afterRunning("rm trueup.baseline.json"))).toEqual(["removed trueup.baseline.json"]);
  });

  it("[shell-changes/user-told] shows it after a command that ended with an error", async () => {
    await at("PreToolUse");
    running("rm CLAUDE.md");
    const answer = await at("PostToolUseFailure");

    expect(linesOf(answer)).toEqual(["removed CLAUDE.md"]);
    expect(answer.hookSpecificOutput?.hookEventName).toBe("PostToolUseFailure");
  });

  it("[shell-changes/agent-told] tells the agent the file, and to leave it until the user has decided", async () => {
    const claude = await afterRunning("rm CLAUDE.md");
    const cursor = await afterRunning("echo back > CLAUDE.md", { cursor_version: "3.35.19", tool_name: "Shell" });

    expect(claude.hookSpecificOutput?.additionalContext).toContain("removed  CLAUDE.md");
    expect(cursor.additional_context).toContain("added  CLAUDE.md");
    for (const said of [claude.hookSpecificOutput?.additionalContext, cursor.additional_context]) {
      expect(said).toContain("no-edit-changes-the-rules-themselves\n\nProtected files changed");
      expect(said).toContain("until they have decided");
    }
  });

  it("[shell-changes/commit-told] shows it when the same command commits the change", async () => {
    startRepository();

    expect(linesOf(await afterRunning(`echo '//' >> trueup.config.ts && ${COMMIT} second`))).toEqual([
      "changed trueup.config.ts",
    ]);
    expect(git(PROJECT, "status", "--porcelain").stdout.toString(), "it was committed").toBe("");
  });

  it("says that git switched the branch in the same time, beside the files and never instead of them", async () => {
    startRepository();
    running(`git switch --quiet --create loose; echo loose >> CLAUDE.md; ${COMMIT} loose; git switch --quiet main`);
    const switched = (from: string, to: string) =>
      `Git switched from ${from} to ${to} in the same time, so this may be how the files look there.`;

    const there = await afterRunning("git switch --quiet loose");
    const agent = there.hookSpecificOutput?.additionalContext;
    expect(linesOf(there)).toEqual(["changed CLAUDE.md"]);
    expect(there.systemMessage).toContain(`\n\n${switched("main", "loose")}\n\n`);
    expect(agent).toContain(`\n\n${switched("main", "loose")}\n\n`);
    expect(agent).toContain("until they have decided");

    const { systemMessage } = await afterRunning("git switch --quiet --detach main");
    expect(systemMessage).toContain(switched("loose", "a commit on no branch"));

    const own = await afterRunning(`echo x >> CLAUDE.md; ${COMMIT} own`);
    expect(linesOf(own)).toEqual(["changed CLAUDE.md"]);
    expect(own.systemMessage, "a commit is no switch").toBe(
      there.systemMessage?.replace(`${switched("main", "loose")}\n\n`, ""),
    );
    expect(await afterRunning("git switch --quiet --create same"), "no file differs").toEqual(SILENT);

    await at("PreToolUse");
    running("rm CLAUDE.md");
    vi.stubEnv("PATH", "");
    expect(linesOf(await at("PostToolUse")), "git cannot be run").toEqual(["removed CLAUDE.md"]);
  });

  it("[shell-changes/folder-told] counts a package folder that is removed or moved", async () => {
    expect(linesOf(await afterRunning("rm -r packages/lib"))).toEqual(["removed packages/lib/trueup.config.ts"]);
    expect(linesOf(await afterRunning("mv packages/app packages/site"))).toEqual([
      "removed packages/app/trueup.config.ts",
      "added packages/site/trueup.config.ts",
    ]);
    expect(linesOf(await afterRunning("mv packages elsewhere"))).toEqual(["removed packages/site/trueup.config.ts"]);
  });

  it("[shell-changes/left-alone] leaves every file as the command left it", async () => {
    const answer = await afterRunning("echo loose > trueup.config.ts; rm -r packages/lib; echo x >> CLAUDE.md");
    await at("PreToolUse");

    expect(linesOf(answer)).toHaveLength(3);
    expect(textOf("trueup.config.ts")).toBe("loose\n");
    expect(textOf("CLAUDE.md")).toBe("# Rules\nx\n");
    expect(readdirSync(inProject("packages"))).toEqual(["app"]);
  });
});

describe("a shell command that leaves the protected files as they were", () => {
  it("[shell-changes/quiet] causes no message", async () => {
    expect(await afterRunning("echo x > notes.md; mkdir -p packages/lib/src; touch trueup.config.ts")).toEqual(SILENT);
    expect(await afterRunning("echo x >> CLAUDE.md; printf '# Rules\\n' > CLAUDE.md")).toEqual(SILENT);
  });

  it("[shell-changes/quiet] causes none about an older change either, whoever made it", async () => {
    expect(linesOf(await afterRunning("echo x >> CLAUDE.md"))).toEqual(["changed CLAUDE.md"]);
    expect(await afterRunning("ls")).toEqual(SILENT);

    put("trueup.config.ts", `${ROOT_RULEBOOK}// by the user\n`);
    expect(await afterRunning("ls")).toEqual(SILENT);
  });

  it("[shell-changes/quiet] causes none when the user's answer to a prompt adds a permission to the settings", async () => {
    put(".claude/settings.json", HOOKED);
    const allowing = `{ "permissions": { "allow": ["Bash(ls)"] }`;

    expect(await afterRunning(`echo '${allowing} }' > .claude/settings.local.json`)).toEqual(SILENT);
    expect(
      await afterRunning(`echo '${allowing}, ${HOOKED.slice(1)}' > .claude/settings.json`),
    ).toEqual(SILENT);
  });

  it("[shell-changes/quiet] causes none where the project gave its protection up", async () => {
    put("trueup.config.ts", ROOT_RULEBOOK.replace(/protect: .*/, 'protect: { paths: ["CLAUDE.md"], decision: "allow" },'));

    expect(await afterRunning("rm CLAUDE.md; echo '//' >> trueup.config.ts")).toEqual(SILENT);
  });

  it("[shell-changes/quiet] causes none about a file the project makes an exception for", async () => {
    const except = ["packages/app/**", ".claude/settings.json", ".claude/rules/drafts/**"];
    put("trueup.config.ts", sparing(except));
    put(".claude/settings.json", HOOKED);

    expect(
      await afterRunning(
        "rm packages/app/trueup.config.ts .claude/settings.json; mkdir .claude/rules/drafts; echo x > .claude/rules/drafts/new.md",
      ),
    ).toEqual(SILENT);
    expect(linesOf(await afterRunning("rm packages/lib/trueup.config.ts .claude/rules/style.md"))).toEqual([
      "removed .claude/rules/style.md",
      "removed packages/lib/trueup.config.ts",
    ]);
  });
});

describe("a project inside another one", () => {
  it("[shell-changes/user-told] is not opened by an exception of the outer one", async () => {
    put("trueup.config.ts", sparing(["tools/**"]));
    put("tools/trueup.config.ts", "export default {};\n");
    const inner = inProject("tools");
    const session = guardFor(inner, inner);

    await session(payloadOf("PreToolUse"));
    running("rm tools/trueup.config.ts");
    const { output } = await session(payloadOf("PostToolUse"));

    expect(linesOf(JSON.parse(output))).toEqual(["removed trueup.config.ts"]);
  });
});

describe("a command the guard did not see the end of", () => {
  const ONCE = "told once";

  it("[shell-changes/user-told] is told at the next command when it was cancelled", async () => {
    await at("PreToolUse");
    running("rm CLAUDE.md");
    const next = await at("PreToolUse");

    expect(linesOf(next)).toEqual(["removed CLAUDE.md"]);
    expect(next.hookSpecificOutput?.hookEventName).toBe("PreToolUse");
    expect(await at("PostToolUse"), ONCE).toEqual(SILENT);
    expect(await afterRunning("ls"), ONCE).toEqual(SILENT);
  });

  it("[shell-changes/user-told] is told at a later command when it went on in the background", async () => {
    await at("PreToolUse");
    expect(await at("PostToolUse", { tool_response: { backgroundTaskId: "b1" } })).toEqual(SILENT);
    expect(await afterRunning("ls")).toEqual(SILENT);

    running("rm CLAUDE.md");
    expect(linesOf(await at("PreToolUse"))).toEqual(["removed CLAUDE.md"]);
    expect(await at("PostToolUse"), ONCE).toEqual(SILENT);
  });

  it("is told when an update replaced the version that saw it start", async () => {
    startRepository();
    await at("PreToolUse");
    const [name = ""] = readdirSync(join(HOME, "tmp"));
    const { watched, states, unseen } = JSON.parse(textOf(join(HOME, "tmp", name)));
    const { settings, ...older } = watched;
    for (const path of settings) delete states[path];
    older.roots = [{ root: PROJECT, members: ["packages/*"], protect: ["CLAUDE.md", ".claude/rules/**"] }];
    wrote(HOME, join("tmp", name), JSON.stringify({ watched: older, states, unseen }));
    running("rm CLAUDE.md");

    const answer = await at("PostToolUse");
    expect(linesOf(answer)).toEqual(["removed CLAUDE.md"]);
    expect(answer.systemMessage, "older notes name no branch").not.toContain("Git switched");
  });
});

describe("a command the guard did not see the start of", () => {
  it("is said to be unchecked, but only where there is something to protect", async () => {
    const { systemMessage, hookSpecificOutput } = await at("PostToolUse");

    expect(systemMessage).toContain("could not tell whether this command changed a protected file");
    expect(hookSpecificOutput?.additionalContext).toBe(systemMessage);

    const { output } = await guardFor(PROJECT)(payloadOf("PostToolUse"));
    expect(output, "a host that names no project folder").toContain("could not tell");

    for (const rulebook of ["trueup.config.ts", "packages/lib/trueup.config.ts"]) discard(inProject(rulebook));
    expect(await at("PostToolUse", { session_id: "two" })).toEqual(SILENT);
  });
});

describe("a payload that is no shell command of a session", () => {
  it("is judged as an edit when it is one", async () => {
    const edit = { tool_name: "Write", tool_input: { file_path: inProject("trueup.config.ts"), content: "" } };

    expect((await at("PreToolUse", edit)).hookSpecificOutput).toMatchObject({ permissionDecision: "ask" });
  });

  it("is let through without a word when nothing can be made of it", async () => {
    expect(await at("PreToolUse", { tool_input: undefined })).toEqual(SILENT);
    expect(await at("PermissionRequest")).toEqual(SILENT);
  });
});

describe("two sessions at once", () => {
  it("each hear what changed during their own command, from notes nobody else can read", async () => {
    const other = { session_id: "two" };
    await at("PreToolUse");
    await at("PreToolUse", other);
    running("rm CLAUDE.md");

    expect(linesOf(await at("PostToolUse"))).toEqual(["removed CLAUDE.md"]);
    expect(linesOf(await at("PostToolUse", other))).toEqual(["removed CLAUDE.md"]);

    const notes = readdirSync(join(HOME, "tmp")).map((name) => statSync(join(HOME, "tmp", name)).mode.toString(8));
    expect(notes).toEqual(["100600", "100600"]);
  });
});
