import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyOfFixture, discard, fixtureAt } from "../../support/fixtures.ts";
import { guardFor, REACHES_DOMAIN } from "../../support/guard.ts";
import { baselinePathIn, writeBaseline } from "../../../src/adapters/baseline-file.ts";
import { check } from "../../../src/main.ts";
import { baselineOf } from "../../../src/ratchet/apply.ts";

let PROJECT = "";
let BASELINE = "";
let NEW_FILE = "";

const guard = (payload: unknown) => guardFor(PROJECT)(payload);

const writing = (path: string, content: string) => ({
  tool_name: "Write",
  tool_input: { file_path: path, content },
});

const REACHES_NOTHING = "export const added = 1;\n";

beforeEach(() => {
  PROJECT = copyOfFixture("guarded");
  BASELINE = baselinePathIn(PROJECT);
  NEW_FILE = join(PROJECT, "src/engine/added.ts");
});

afterEach(() => {
  discard(PROJECT);
});

describe("guarding a proposed write", () => {
  it("blocks a file that has not been written yet", async () => {
    const { output } = await guard(writing(NEW_FILE, REACHES_DOMAIN));
    const decision = JSON.parse(output);

    expect(decision.hookSpecificOutput.permissionDecision).toBe("deny");
    expect(decision.hookSpecificOutput.permissionDecisionReason).toContain("may not reach domain");
    expect(existsSync(NEW_FILE)).toBe(false);
  });

  it("names the file once beside the claim, so a message that reads as a fragment has a subject", async () => {
    const { output } = await guard(writing(NEW_FILE, REACHES_DOMAIN));
    const reason: string = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;

    expect(reason).toContain('<claim name="every-import-respects-its-zone-boundary" file="src/engine/added.ts"');
    expect(reason.split("src/engine/added.ts").length - 1).toBe(1);
    expect(reason).not.toContain(PROJECT);
  });

  it("says nothing about reach when the refused path falls in no zone", async () => {
    const { output } = await guard(writing(join(PROJECT, "src/loose.ts"), "export const loose = 1;\n"));
    const reason = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;

    expect(reason).toContain("matches no zone");
    expect(reason).not.toContain("may reach");
  });

  it("names the command the project is run by inside the guidance it hands back", async () => {
    const { output } = await guard(writing(join(PROJECT, "src/loose.ts"), "export const loose = 1;\n"));
    const reason = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;

    expect(reason).toContain("`trueup explain <file>`");
  });

  it("separates the zones a refused file may reach rather than running them together", async () => {
    const gap = 'import { nope } from "./nowhere.js";\n\nexport const gap = nope;\n';
    const { output } = await guard(writing(join(PROJECT, "src/domain/gap.ts"), gap));
    const reason = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;

    expect(reason).toContain('<reach from="domain">\n* engine\n* domain\n</reach>');
  });

  it("says what the file may reach, so the next attempt is not a guess", async () => {
    const { output } = await guard(writing(NEW_FILE, REACHES_DOMAIN));
    const reason: string = JSON.parse(output).hookSpecificOutput.permissionDecisionReason;

    expect(reason).toContain('<reach from="engine">\n* engine\n</reach>');
  });

  it("allows a proposal that breaks nothing, despite an existing violation elsewhere", async () => {
    expect((await guard(writing(NEW_FILE, REACHES_NOTHING))).output).toBe("");
  });

  it("allows a proposal whose violation is already in the baseline", async () => {
    const report = await check({
      root: PROJECT,
      roots: [join(PROJECT, "src")],
      zones: [
        { name: "engine", patterns: ["src/engine/**"] },
        { name: "domain", patterns: ["src/domain/**"] },
      ],
      boundaries: [{ from: "engine", allow: [] }],
      overlay: new Map([[NEW_FILE, REACHES_DOMAIN]]),
    });
    writeBaseline(BASELINE, baselineOf(report, PROJECT));

    expect((await guard(writing(NEW_FILE, REACHES_DOMAIN))).output).toBe("");
  });

  it("ignores a file the project does not analyse", async () => {
    expect((await guard(writing(join(PROJECT, "notes.md"), "# hello"))).output).toBe("");
  });

  it("ignores a path outside the analysed roots", async () => {
    expect((await guard(writing(join(PROJECT, "scripts/tool.ts"), REACHES_DOMAIN))).output).toBe("");
  });

  it("ignores a path inside a directory the analysis skips", async () => {
    const inside = join(PROJECT, "src/build/added.ts");
    expect((await guard(writing(inside, REACHES_DOMAIN))).output).toBe("");
  });

  it("ignores a tool that writes nothing", async () => {
    expect((await guard({ tool_name: "Bash", tool_input: { command: "ls" } })).output).toBe("");
  });

  it("stays out of the way when the payload is not usable", async () => {
    expect((await guard("not json at all")).output).toBe("");
    expect((await guard({ tool_name: "Write", tool_input: {} })).output).toBe("");
  });

  it("never fails the hook itself, so a broken guard cannot block every edit", async () => {
    expect((await guard(writing(NEW_FILE, REACHES_DOMAIN))).code).toBe(0);
    expect((await guard("not json at all")).code).toBe(0);
  });
});

describe("guarding a proposed edit", () => {
  it("applies the replacement to the file on disk before judging it", async () => {
    const { output } = await guard({
      tool_name: "Edit",
      tool_input: {
        file_path: join(PROJECT, "src/engine/runner.ts"),
        old_string: 'import { thing } from "../domain/thing.js";',
        new_string: "const thing = 1;",
      },
    });

    expect(output).toBe("");
  });

  it("ignores an edit whose anchor is not in the file", async () => {
    const { output } = await guard({
      tool_name: "Edit",
      tool_input: {
        file_path: join(PROJECT, "src/engine/runner.ts"),
        old_string: "text that is absent",
        new_string: "whatever",
      },
    });

    expect(output).toBe("");
  });
});

const CLAIM = "no-edit-changes-the-rules-themselves";

const refusalFor = async (path: string): Promise<string> => {
  const { output } = await guard(writing(path, "whatever"));
  return output === "" ? "" : JSON.parse(output).hookSpecificOutput.permissionDecisionReason;
};

describe("refusing to let the rules be edited", () => {
  it("blocks the config the rules are read from", async () => {
    expect(await refusalFor(join(PROJECT, "trueup.config.ts"))).toContain(`${CLAIM}  trueup.config.ts`);
  });

  it("blocks the baseline, so a violation cannot be recorded away", async () => {
    expect(await refusalFor(BASELINE)).toContain(CLAIM);
  });

  it("blocks whatever else the project listed as protected", async () => {
    expect(await refusalFor(join(PROJECT, "locked/thing.ts"))).toContain(`${CLAIM}  locked/thing.ts`);
  });

  it("protects files the analysis would never have looked at", async () => {
    expect(await refusalFor(join(PROJECT, "locked/notes.md"))).toContain(CLAIM);
  });

  it("asks rather than refuses, so setup is still possible", async () => {
    const { output } = await guard(writing(join(PROJECT, "trueup.config.ts"), "whatever"));
    const { hookSpecificOutput: result } = JSON.parse(output);

    expect(result.permissionDecision).toBe("ask");
    expect(result.permissionDecisionReason).toContain("Approve it if this is setup");
  });

  it("leaves every other file to the ordinary rules", async () => {
    expect(await refusalFor(join(PROJECT, "src/engine/spare.ts"))).toBe("");
  });

  it("reports rather than denies once the write has already happened", async () => {
    const { output } = await guard({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__serena__replace_symbol_body",
      tool_input: { relative_path: "trueup.config.ts" },
    });
    const { hookSpecificOutput: result, additional_context: cursorContext } = JSON.parse(output);

    expect(result.hookEventName).toBe("PostToolUse");
    expect(result.permissionDecision).toBeUndefined();
    expect(result.additionalContext).toContain(CLAIM);
    expect(cursorContext, "a key Claude does not know could fail its schema").toBeUndefined();
  });

  it("leaves a written edit to the user, who may have approved it, and never says to undo it", async () => {
    const { output } = await guard({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__serena__rename_symbol",
      tool_input: { relative_path: "trueup.config.ts", name_path: "zones", new_name: "areas" },
    });
    const said: string = JSON.parse(output).hookSpecificOutput.additionalContext;

    expect(said.split("\n")[0]).toBe("Nothing is broken, but this is worth knowing before you go on.");
    expect(said).toContain(CLAIM);
    expect(said).toContain("If the user approved this edit, go on.");
    expect(said).not.toContain("An agent is asking");
  });
});

const reviewing = (input: Record<string, unknown>) =>
  guard({ hook_event_name: "PostToolUse", tool_name: "Write", tool_input: input });

const contextOf = (output: string): string => JSON.parse(output).hookSpecificOutput.additionalContext;

describe("reviewing a change that named no file", () => {
  it("looks at the whole project rather than asking whether nothing is protected", async () => {
    const { code, output } = await reviewing({});

    expect(code).toBe(0);
    expect(contextOf(output)).toContain("src/engine/runner.ts");
  });
});

describe("what a review says beside the file it was asked about", () => {
  const CLEAN = () => ({ file_path: join(PROJECT, "src/domain/thing.ts") });

  it("carries a baseline entry that has gone stale, but only where it named no file", async () => {
    writeBaseline(BASELINE, {
      entries: [
        { claim: "every-import-respects-its-zone-boundary", file: null, message: "a rule since dropped" },
        {
          claim: "every-import-respects-its-zone-boundary",
          file: "src/engine/runner.ts",
          message: "a finding since fixed",
        },
      ],
    });

    const said = contextOf((await reviewing(CLEAN())).output);

    expect(said).toContain("a rule since dropped");
    expect(said).not.toContain("a finding since fixed");
  });

  const withUndeclaredZone = () => {
    const path = join(PROJECT, "trueup.config.ts");
    writeFileSync(path, readFileSync(path, "utf8").replace("allow: []", 'allow: ["ghost"]'), "utf8");
  };

  it("says nothing after an edit about a finding without a file that the baseline accepts", async () => {
    withUndeclaredZone();
    writeBaseline(BASELINE, {
      entries: [
        {
          claim: "every-rule-names-a-declared-zone",
          file: null,
          message: "boundary rule from engine names zone ghost, which is not declared",
        },
      ],
    });

    expect((await reviewing(CLEAN())).output).toBe("");
    expect((await reviewing({})).output).not.toContain("ghost");
  });

  it("leaves out a rule that is broken project-wide, having been asked about one file", async () => {
    withUndeclaredZone();

    expect((await reviewing(CLEAN())).output).toBe("");
  });

  it("names that rule once the review covers the whole project rather than one file", async () => {
    withUndeclaredZone();

    expect(contextOf((await reviewing({})).output)).toContain("names zone ghost, which is not declared");
  });
});

describe("a hook it has no rulebook to answer with", () => {
  it("stays out of the way when nothing above the file declares any rules", async () => {
    const empty = mkdtempSync(join(tmpdir(), "trueup-guard-"));

    try {
      const { code, output } = await guardFor(empty)(
        writing(join(empty, "src/x.ts"), "export const x = 1;\n"),
      );

      expect(code).toBe(0);
      expect(output).toBe("");
    } finally {
      rmSync(empty, { recursive: true });
    }
  });

  it("says nothing about that rulebook for a payload it could not read in the first place", async () => {
    expect((await guardFor(fixtureAt("broken-rulebook"))("not json at all")).output).toBe("");
  });
});

describe("a project whose sources sit under more than one root", () => {
  const TWO_ROOTS = fixtureAt("guarded-two-roots");
  const proposing = guardFor(TWO_ROOTS);

  const refusalIn = async (path: string, content: string): Promise<string> => {
    const { output } = await proposing(writing(join(TWO_ROOTS, path), content));
    return output === "" ? "" : JSON.parse(output).hookSpecificOutput.permissionDecisionReason;
  };

  it("judges a write under the first root", async () => {
    const said = await refusalIn("src/engine/added.ts", 'import { thing } from "../domain/thing.js";\n');

    expect(said).toContain("may not reach domain");
  });

  it("judges a write under the second root, not only the one listed first", async () => {
    const said = await refusalIn("tools/added.ts", 'import { thing } from "../src/domain/thing.js";\n');

    expect(said).toContain("may not reach domain");
  });
});

describe("a write that reaches past the door of a package", () => {
  it("is refused with the name of the door", async () => {
    const root = fixtureAt("federated");
    const past = 'import { thing } from "../../../packages/lib/src/domain/thing.ts";\n\nexport const added = thing;\n';
    const { output } = await guardFor(root)(writing(join(root, "apps/docs/src/added.ts"), past));

    expect(JSON.parse(output).hookSpecificOutput.permissionDecisionReason).toContain(
      "every other package reaches it through lib/api and nowhere else",
    );
  });
});

describe("guarding a file that was already broken", () => {
  const mending = () => join(PROJECT, "src/engine/mending.ts");
  const STOOD = "already there before this edit: ";
  const BROKEN = `import { a } from "./gone.js";\n${REACHES_DOMAIN}\nexport const first = a;\n`;

  const refusalOf = async (before: string, after: string): Promise<string> => {
    writeFileSync(mending(), before, "utf8");
    const { output } = await guard(writing(mending(), after));
    return JSON.parse(output).hookSpecificOutput.permissionDecisionReason;
  };

  it("tells the findings that stood before the edit from the one the edit brings in", async () => {
    const reason = await refusalOf(BROKEN, `import { typo } from "./typo.js";\n${BROKEN}\nexport const second = typo;\n`);

    expect(reason).toContain(`${STOOD}imports ./gone.js, which does not resolve`);
    expect(reason).toContain(`${STOOD}is engine and may not reach domain`);
    expect(reason).toContain("imports ./typo.js, which does not resolve");
    expect(reason).not.toContain(`${STOOD}imports ./typo.js`);
  });

  it("judges an edit of a file that could not be read as code before", async () => {
    const reason = await refusalOf("export const = ;\n", 'export { b } from "./missing.js";\n');

    expect(reason).toContain("./missing.js, which does not resolve");
    expect(reason).not.toContain(STOOD);
  });

  it("says nothing about a prior state once the write has landed, there being no edit to compare", async () => {
    writeFileSync(mending(), BROKEN, "utf8");

    const { output } = await guard({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: mending() },
    });
    const said: string = JSON.parse(output).hookSpecificOutput.additionalContext;

    expect(said).toContain("./gone.js, which does not resolve");
    expect(said).not.toContain(STOOD);
  });
});

describe("a project that lets its rulebook be edited", () => {
  const RULEBOOK = fixtureAt("guarded-rulebook");
  const editing = guardFor(RULEBOOK);

  it("does not analyse the rulebook it was told to ignore, so the edit stands", async () => {
    const path = join(RULEBOOK, "trueup.config.ts");
    const { output } = await editing(writing(path, "export default { zones: [] };\n"));

    expect(output).toBe("");
  });
});
