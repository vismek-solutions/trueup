import { appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GUARDED_FOR_SERENA, guardFor } from "../../support/guard.ts";
import { copyOfFixture, discard, fixtureAt } from "../../support/fixtures.ts";

const guard = guardFor(GUARDED_FOR_SERENA);
const RUNNER = "src/engine/runner.ts";
const IMPORTS_DOMAIN = 'import { thing } from "../domain/thing.js";';

const replacing = (input: Record<string, unknown>) => ({
  tool_name: "mcp__serena__replace_content",
  tool_input: { relative_path: RUNNER, mode: "literal", ...input },
});

describe("guarding a replacement proposed through Serena", () => {
  it("resolves the relative path against the project root and blocks", async () => {
    const { output } = await guard(replacing({ needle: "export const run", repl: "export const start" }));
    const reason: string = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;

    expect(reason).toContain(`<claim name="every-import-respects-its-zone-boundary" file="${RUNNER}"`);
    expect(reason).toContain("may not reach domain");
  });

  it("keeps the whole remedy inside the guidance tag, so its bullets do not read as a new block", async () => {
    const { output } = await guard(replacing({ needle: "export const run", repl: "export const start" }));
    const reason: string = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;
    const guidance = reason.split("<guidance>\n")[1]?.split("</guidance>")[0] ?? "";

    expect(guidance).toContain("\nDo this:\n- Move the code to a zone that may reach the target.");
  });

  it("allows a replacement that removes the violation", async () => {
    const { output } = await guard(replacing({ needle: IMPORTS_DOMAIN, repl: "const thing = 1;" }));
    expect(output).toBe("");
  });

  it("offers no opinion on a regex replacement, whose dialect it cannot reproduce", async () => {
    const { output } = await guard(replacing({ mode: "regex", needle: "export const run.*", repl: "x" }));
    expect(output).toBe("");
  });

  it("asks about a regex replacement in the rulebook, which needs no result to be ruled on", async () => {
    const { output } = await guard(
      replacing({ relative_path: "trueup.config.ts", mode: "regex", needle: "allow.*", repl: "x" }),
    );
    expect(JSON.parse(output).hookSpecificOutput.permissionDecision).toBe("ask");
  });
});

const beforeTool = (tool: string, input: Record<string, unknown>) => ({
  hook_event_name: "PreToolUse",
  tool_name: `mcp__serena__${tool}`,
  tool_input: input,
});

const afterTool = (tool: string, input: Record<string, unknown>) => ({
  hook_event_name: "PostToolUse",
  tool_name: `mcp__serena__${tool}`,
  tool_input: input,
});

describe("asking before Serena changes a protected file", () => {
  it("rules on every tool that edits the file it names, and lets it edit a source file", async () => {
    const tools = [
      "replace_symbol_body",
      "insert_after_symbol",
      "insert_before_symbol",
      "rename_symbol",
      "safe_delete_symbol",
    ];

    await Promise.all(
      tools.map(async (tool) => {
        const { output } = await guard(beforeTool(tool, { relative_path: "trueup.config.ts" }));
        expect(JSON.parse(output).hookSpecificOutput.permissionDecision, tool).toBe("ask");
        expect((await guard(beforeTool(tool, { relative_path: RUNNER }))).output, tool).toBe("");
      }),
    );
  });

  it("does not take a tool that only reads for an edit", async () => {
    const { output } = await guard(beforeTool("find_symbol", { relative_path: "trueup.config.ts" }));
    expect(output).toBe("");
  });

  const sweeping = (input: Record<string, unknown>) =>
    beforeTool("replace_in_files", { needle: "engine", repl: "motor", mode: "literal", ...input });

  it("asks once about all protected files a replacement would change, and says how to spare them", async () => {
    const { output } = await guardFor(fixtureAt("federated-extras"))(sweeping({ needle: "define" }));
    const { permissionDecision, permissionDecisionReason: reason } = JSON.parse(output).hookSpecificOutput;

    expect(permissionDecision).toBe("ask");
    expect(reason).toContain(
      "no-edit-changes-the-rules-themselves  trueup.config.ts, packages/core/trueup.config.ts, packages/ui/trueup.config.ts\n",
    );
    expect(reason.split("An agent is asking")).toHaveLength(2);
    expect(reason).toContain("paths_exclude_glob");
  });

  it("refuses it when the session asks nobody", async () => {
    const { output } = await guard({ ...sweeping({}), permission_mode: "auto" });
    expect(JSON.parse(output).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("lets a replacement run that leaves the protected files as they are", async () => {
    const sparing = [{ needle: "thing" }, { relative_path: "src" }, { dry_run: true }];

    await Promise.all(
      sparing.map(async (input) => {
        expect((await guard(sweeping(input))).output, JSON.stringify(input)).toBe("");
      }),
    );
  });
});

describe("a replacement across files that changed a protected file", () => {
  const replacement = { needle: "engine", repl: "motor", mode: "literal" };
  let project = "";
  let notes = "";

  beforeEach(() => {
    project = copyOfFixture("guarded-serena");
    notes = mkdtempSync(join(tmpdir(), "trueup-notes-"));
    vi.stubEnv("TMPDIR", notes);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    discard(project);
    discard(notes);
  });

  const said = async (payload: object, session = "one") => {
    const { output } = await guardFor(project)({ ...payload, session_id: `in ${session}` });
    const { systemMessage = "", hookSpecificOutput: told = {} } = output === "" ? {} : JSON.parse(output);
    return { user: systemMessage, agent: told.additionalContext ?? "", ruling: told.permissionDecision };
  };

  const loosenRulebook = (): void => appendFileSync(join(project, "trueup.config.ts"), "// loose\n");

  it("is told to the user and the agent when nobody was asked, whichever path the call named", async () => {
    const named = ["", ".", "trueup.config.ts"].map((relative_path) => ({
      ...replacement,
      needle: "a pattern Serena reads in its own way",
      relative_path,
    }));
    const inSessions = (moment: typeof beforeTool) =>
      Promise.all(named.map((input) => said(moment("replace_in_files", input), input.relative_path)));

    const before = await inSessions(beforeTool);
    loosenRulebook();
    const after = await inSessions(afterTool);

    expect(before.map(({ ruling }) => ruling)).toEqual([undefined, undefined, undefined]);
    for (const { user, agent } of after) {
      expect(user).toBe(
        "Protected files changed during a replacement across files.\n\n  changed  trueup.config.ts\n\ntrueup left them as they are. Undo what you did not want.",
      );
      expect(agent).toContain("Leave the files as they are until they have decided.");
      expect(agent, "a changed rulebook judges nothing").not.toContain(RUNNER);
    }
  });

  it("is still told when another session or a shell command took its own notes in between", async () => {
    const elsewhere = { ...replacement, relative_path: "src" };
    await said(beforeTool("replace_in_files", elsewhere));
    loosenRulebook();
    await said(beforeTool("replace_in_files", elsewhere), "two");
    await said({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" } });

    const { user } = await said(afterTool("replace_in_files", elsewhere));
    expect(user).toContain("changed  trueup.config.ts");
  });

  it("is not told again when the user was asked about that file, and the review goes on", async () => {
    const { ruling } = await said(beforeTool("replace_in_files", replacement));
    loosenRulebook();
    const { user, agent } = await said(afterTool("replace_in_files", replacement));

    expect(ruling).toBe("ask");
    expect(user).toBe("");
    expect(agent).toContain(RUNNER);
    expect(agent).not.toContain("Protected files changed");
  });

  it("leaves the review as it was when none changed, or nothing was noted before", async () => {
    const elsewhere = { ...replacement, relative_path: "src" };
    const unnoted = await said(afterTool("replace_in_files", elsewhere));
    await said(beforeTool("replace_in_files", elsewhere));
    const unchanged = await said(afterTool("replace_in_files", elsewhere));

    expect(unnoted.agent).toContain(RUNNER);
    expect(unchanged).toEqual(unnoted);
  });
});

describe("reviewing an edit Serena has already written", () => {
  it("reports the file it was told about, without claiming it can deny", async () => {
    const { output } = await guard(afterTool("replace_symbol_body", { relative_path: RUNNER, body: "" }));
    const { hookSpecificOutput: result } = JSON.parse(output);

    expect(result.hookEventName).toBe("PostToolUse");
    expect(result.permissionDecision).toBeUndefined();
    expect(result.additionalContext).toContain(
      `<claim name="every-import-respects-its-zone-boundary" file="${RUNNER}"`,
    );
  });

  it("names each offending file when the tool touched files it did not name", async () => {
    const { output } = await guard(
      afterTool("replace_in_files", { needle: "a", repl: "b", mode: "literal" }),
    );
    const context: string = JSON.parse(output).hookSpecificOutput.additionalContext;

    expect(context).toContain('<claim name="every-import-respects-its-zone-boundary" errors="1">');
    expect(context).toContain(`* ${RUNNER} is engine`);
  });

  it("stays quiet about a file that breaks nothing", async () => {
    const { output } = await guard(
      afterTool("replace_symbol_body", { relative_path: "src/domain/thing.ts" }),
    );
    expect(output).toBe("");
  });

  const contextAfter = async (tool: string, input: Record<string, unknown>): Promise<string> => {
    const { output } = await guard(afterTool(tool, input));
    return output === "" ? "" : JSON.parse(output).hookSpecificOutput.additionalContext;
  };

  it("looks past a directory a bulk replace was scoped to, which names no file to check", async () => {
    expect(await contextAfter("replace_in_files", { relative_path: "src/domain" })).toContain(RUNNER);
  });

  it("leaves the linters to the full check", async () => {
    expect(await contextAfter("replace_in_files", { needle: "a", repl: "b" })).not.toContain("a-linter");
  });

  it("holds the folders of a package to the limit that package sets", async () => {
    const { output } = await guardFor(fixtureAt("federated-extras"))(
      afterTool("replace_in_files", { needle: "a", repl: "b", mode: "literal" }),
    );

    expect(JSON.parse(output).hookSpecificOutput.additionalContext).toContain(
      "packages/ui/src/view holds 3 files, more than the 1 allowed",
    );
  });

  it("looks past the file a rename named, since the files it rewrote are the others", async () => {
    const said = await contextAfter("rename_symbol", {
      relative_path: "src/domain/thing.ts",
      name_path: "thing",
      new_name: "widget",
    });

    expect(said).toContain(RUNNER);
  });

  const BUDGETED = fixtureAt("guarded-budget");

  const afterEditIn = async (cwd: string, path: string): Promise<string> => {
    const { output } = await guardFor(cwd)(afterTool("replace_symbol_body", { relative_path: path }));
    return output === "" ? "" : JSON.parse(output).hookSpecificOutput.additionalContext;
  };

  it("carries the review budget, which is about the change and not the file just edited", async () => {
    expect(await afterEditIn(BUDGETED, "src/domain/thing.ts")).toContain("no-change-outgrows-its-review");
  });

  it("says nothing is broken when only the budget has something to say", async () => {
    const said = await afterEditIn(BUDGETED, "src/domain/thing.ts");

    expect(said.split("\n")[0]).toBe("Nothing is broken, but this is worth knowing before you go on.");
  });

  it("carries the budget beside a real refusal rather than instead of it", async () => {
    const said = await afterEditIn(BUDGETED, "src/engine/runner.ts");

    expect(said).toContain("no-change-outgrows-its-review");
    expect(said.split("\n")[0]).toContain("it breaks one of the project's architecture rules");
  });

  it("tells about a change over a strict budget, and about no other error that names no file", async () => {
    const strict = fixtureAt("guarded-strict-budget");
    const said = await afterEditIn(strict, "src/domain/thing.ts");

    expect(said.split("\n")[0]).toBe(
      "That edit is written. The change as a whole breaks a rule now, so the full check fails until this is settled.",
    );
    expect(said).toContain("no-change-outgrows-its-review\n  +44 / -2 against main, over the +10 / -10");
    expect(said).not.toContain("planned");

    const written = { file_path: `${strict}/src/domain/thing.ts`, content: "export const thing = 2;\n" };
    const before = { hook_event_name: "PreToolUse", tool_name: "Write", tool_input: written };
    expect((await guardFor(strict)(before)).output, "an edit may shrink the change").toBe("");
  });

  it("names a strict budget once when the tool touched files it did not name", async () => {
    const { output } = await guardFor(fixtureAt("guarded-strict-budget"))(
      afterTool("replace_in_files", { needle: "a", repl: "b", mode: "literal" }),
    );

    expect(JSON.parse(output).hookSpecificOutput.additionalContext.split("+44 / -2 against main")).toHaveLength(2);
  });

  it("speaks only of the rules when they were the thing edited, with no other note riding along", async () => {
    const said = await afterEditIn(BUDGETED, "trueup.config.ts");

    const claims = said.split("\n").filter((line) => line.includes("no-"));

    expect(claims).toEqual(["no-edit-changes-the-rules-themselves  trueup.config.ts"]);
  });

  it("stays silent where no budget is set and nothing is broken", async () => {
    expect(await afterEditIn(GUARDED_FOR_SERENA, "src/domain/thing.ts")).toBe("");
  });

  it("says the findings may pre-date a change that named no single file", async () => {
    const said = await contextAfter("replace_in_files", { needle: "a", repl: "b", mode: "literal" });

    expect(said.split("\n")[0]).toContain("may pre-date the change");
    expect(said).not.toContain("That edit broke");
  });
});
