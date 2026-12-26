import { existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { discard } from "../../support/fixtures.ts";
import { guardFor, REACHES_DOMAIN } from "../../support/guard.ts";

const ROOT_RULEBOOK = `export default {
  include: ["packages"],
  members: ["packages/*", "apps/*"],
  protect: ["CLAUDE.md"],
};
`;

const PACKAGE_RULEBOOK = `export default {
  zones: [
    { name: "engine", patterns: ["src/engine/**"] },
    { name: "domain", patterns: ["src/domain/**"] },
  ],
  boundaries: [{ from: "engine", allow: [] }],
};
`;

const unreadable = (rulebook: string): string => `import "./gone.js";\n${rulebook}`;

const CLEAN = "export const added = 1;\n";

let PROJECT = "";

const inProject = (path: string): string => resolve(PROJECT, path);

const put = (path: string, text: string): void => {
  mkdirSync(dirname(inProject(path)), { recursive: true });
  writeFileSync(inProject(path), text, "utf8");
};

const breakPackage = (): void => put("packages/lib/trueup.config.ts", unreadable(PACKAGE_RULEBOOK));
const breakRoot = (): void => put("trueup.config.ts", unreadable(ROOT_RULEBOOK));

const ORDINARY = "packages/lib/src/engine/added.ts";

const writing = (path: string, content = CLEAN) => ({
  hook_event_name: "PreToolUse",
  tool_name: "Write",
  tool_input: { file_path: inProject(path), content },
});

const written = (path: string) => ({
  hook_event_name: "PostToolUse",
  tool_name: "Write",
  tool_input: { file_path: inProject(path) },
});

const regexReplacing = (path: string) => ({
  hook_event_name: "PreToolUse",
  tool_name: "mcp__serena__replace_content",
  tool_input: { relative_path: path, mode: "regex", needle: "a.*", repl: "b" },
});

const IN_CURSOR = { cursor_version: "3.35.19" };

interface Answered {
  readonly systemMessage?: string;
  readonly additional_context?: string;
  readonly hookSpecificOutput?: {
    readonly permissionDecision?: string;
    readonly permissionDecisionReason?: string;
    readonly additionalContext?: string;
  };
}

const answerTo = async (payload: unknown, cwd = PROJECT): Promise<Answered> => {
  const { output } = await guardFor(cwd, PROJECT)(payload);
  return output === "" ? {} : JSON.parse(output);
};

const decisionOn = async (payload: unknown, cwd = PROJECT): Promise<string> =>
  (await answerTo(payload, cwd)).hookSpecificOutput?.permissionDecision ?? "none";

const REASON = "gone.js";

beforeEach(() => {
  // a hook's working directory is always physical, and tmpdir on macOS is a link
  PROJECT = realpathSync(mkdtempSync(join(tmpdir(), "trueup-unread-")));
  put("trueup.config.ts", ROOT_RULEBOOK);
  put("packages/lib/trueup.config.ts", PACKAGE_RULEBOOK);
  put("packages/app/trueup.config.ts", PACKAGE_RULEBOOK);
  put("packages/lib/src/domain/thing.ts", 'export const thing = "thing";\n');
  put("packages/app/src/engine/run.ts", "export const run = 1;\n");
});

afterEach(() => {
  discard(PROJECT);
});

// node imports a rulebook once per path, so every state needs a project of its own
describe.each([
  { whose: "a package's", breakOne: breakPackage, named: "a rulebook" },
  { whose: "the root", breakOne: breakRoot, named: "the root rulebook" },
])("an edit while $whose rulebook cannot be read", ({ breakOne, named }) => {
  const opening = `trueup did not check this edit, because ${named} could not be read.\n\n`;

  beforeEach(breakOne);

  it("[unread-rulebook/agent-told] tells the agent the reason before the edit, whichever tool makes it", async () => {
    const proposed = await answerTo(writing(ORDINARY));
    const replaced = await answerTo(regexReplacing("packages/lib/src/domain/thing.ts"));
    const inCursor = await answerTo({ ...writing(ORDINARY), ...IN_CURSOR });

    expect(proposed.hookSpecificOutput?.additionalContext).toContain(opening);
    expect(proposed.hookSpecificOutput?.additionalContext).toContain(REASON);
    expect(replaced.hookSpecificOutput?.additionalContext).toContain(REASON);
    expect(inCursor.additional_context).toContain(REASON);
  });

  it("[unread-rulebook/user-told] shows the user the reason before the edit", async () => {
    const { systemMessage } = await answerTo(writing(ORDINARY));

    expect(systemMessage).toContain(opening);
    expect(systemMessage).toContain(REASON);
  });

  it("[unread-rulebook/review-told] tells the agent the reason after the edit", async () => {
    put(ORDINARY, CLEAN);
    const { hookSpecificOutput: result } = await answerTo(written(ORDINARY));

    expect(result?.additionalContext?.slice(0, opening.length), "nothing said before it").toBe(opening);
    expect(result?.additionalContext).toContain(REASON);
    expect((await answerTo({ ...written(ORDINARY), ...IN_CURSOR })).additional_context).toContain(REASON);
  });

  it("[unread-rulebook/no-decision] decides nothing about an ordinary file, not even one that breaks a rule", async () => {
    const { code, output } = await guardFor(PROJECT)(writing(ORDINARY, REACHES_DOMAIN));

    const answer = JSON.parse(output);
    expect(code).toBe(0);
    expect(Object.keys(answer).toSorted()).toEqual(["hookSpecificOutput", "systemMessage"]);
    expect(answer.hookSpecificOutput).not.toHaveProperty("permissionDecision");
  });
});

describe("the protected files while only a package's rulebook cannot be read", () => {
  const expectProtected = async (path: string): Promise<void> => {
    const { hookSpecificOutput: result, systemMessage } = await answerTo(writing(path));

    expect(result?.permissionDecision, path).toBe("ask");
    expect(result?.permissionDecisionReason, path).toContain(`no-edit-changes-the-rules-themselves  ${path}`);
    expect(result?.additionalContext, path).toContain(REASON);
    expect(systemMessage, path).toContain(REASON);
    expect(await decisionOn({ ...writing(path), permission_mode: "acceptEdits" }), path).toBe("deny");
  };

  beforeEach(breakPackage);

  it("[unread-rulebook/rulebooks-held] asks about the root's, a healthy package's and the unreadable one", async () => {
    await expectProtected("trueup.config.ts");
    await expectProtected("packages/app/trueup.config.ts");
    await expectProtected("packages/lib/trueup.config.ts");

    const opened = inProject("packages/lib");
    const { output } = await guardFor(opened, opened)(writing("packages/lib/trueup.config.ts"));
    expect(JSON.parse(output).hookSpecificOutput.permissionDecision, "opened in its package").toBe("ask");
  });

  it("[unread-rulebook/baseline-held] asks about the baseline", async () => {
    await expectProtected("trueup.baseline.json");
  });

  it("[unread-rulebook/listed-held] asks about a file listed under protect", async () => {
    await expectProtected("CLAUDE.md");
  });
});

describe("an edit while the baseline cannot be read", () => {
  it("is not judged, which the agent and the user are both told, and the protection stays", async () => {
    put("trueup.baseline.json", '<<<<<<< HEAD\n{ "entries": [] }\n');
    put(ORDINARY, REACHES_DOMAIN);
    const opening = "trueup did not check this edit, because the baseline could not be read.";

    const proposed = await answerTo(writing(ORDINARY, REACHES_DOMAIN));
    const reviewed = await answerTo(written(ORDINARY));

    expect(proposed.hookSpecificOutput).not.toHaveProperty("permissionDecision");
    for (const said of [
      proposed.systemMessage,
      proposed.hookSpecificOutput?.additionalContext,
      reviewed.hookSpecificOutput?.additionalContext,
    ]) {
      expect(said).toContain(opening);
      expect(said).toContain(inProject("trueup.baseline.json"));
      expect(said).toContain("still protected");
    }
    expect(await decisionOn(writing("CLAUDE.md"))).toBe("ask");
    expect(await decisionOn(writing("trueup.baseline.json")), "its repair is the user's to approve").toBe("ask");
  });
});

describe("adding a rulebook", () => {
  it("[unread-rulebook/new-held] asks wherever trueup would read it, and nowhere else", async () => {
    expect(await decisionOn(writing("trueup.config.js"))).toBe("ask");
    expect(await decisionOn(writing("packages/lib/trueup.config.mjs"))).toBe("ask");
    expect(await decisionOn(writing("packages/fresh/trueup.config.ts"))).toBe("ask");
    expect(await decisionOn(writing("apps/site/trueup.config.ts")), "the second members pattern").toBe("ask");
    expect(await decisionOn(writing("packages/lib/src/domain/trueup.config.ts"))).toBe("none");
    expect(await decisionOn(writing("notes/trueup.config.ts"))).toBe("none");
  });

  it("[unread-rulebook/new-held] asks when the old one was removed or renamed", async () => {
    rmSync(inProject("packages/lib/trueup.config.ts"));
    expect(await decisionOn(writing("packages/lib/trueup.config.ts"))).toBe("ask");

    renameSync(inProject("trueup.config.ts"), inProject("trueup.config.mjs"));
    expect(await decisionOn(writing("trueup.config.ts"))).toBe("ask");

    rmSync(inProject("trueup.config.mjs"));
    expect(await decisionOn(writing("trueup.config.ts"))).toBe("ask");
    expect(await decisionOn(writing("trueup.config.ts"), inProject("packages/app"))).toBe("ask");
    expect(await decisionOn({ ...writing("trueup.config.ts"), permission_mode: "auto" })).toBe("deny");
    expect(await decisionOn(writing("notes.md"))).toBe("none");
  });

  it("[unread-rulebook/new-held] asks about one placed between the root and the package a session was opened in", async () => {
    const opened = inProject("packages/lib");
    const fromEither = [opened, PROJECT].map((cwd) => guardFor(cwd, opened)(writing("packages/trueup.config.ts")));

    for (const { output } of await Promise.all(fromEither)) {
      expect(JSON.parse(output).hookSpecificOutput.permissionDecision).toBe("ask");
    }
  });

  it("[unread-rulebook/new-held] asks in another project the agent changed into, where no rulebook is left", async () => {
    const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), "trueup-elsewhere-")));

    try {
      expect(await decisionOn(writing(join(elsewhere, "trueup.config.ts")), elsewhere)).toBe("ask");
    } finally {
      discard(elsewhere);
    }
  });

  it("[unread-rulebook/new-held] follows the depth of a members pattern, and skips the folders trueup skips", async () => {
    put("trueup.config.ts", ROOT_RULEBOOK.replace('"packages/*"', '"packages/**/lib", "!packages/old/lib"'));

    expect(await decisionOn(writing("packages/nested/lib/trueup.config.ts"))).toBe("ask");
    expect(await decisionOn(writing("packages/old/lib/trueup.config.ts")), "left out by the root").not.toBe("ask");
    expect(await decisionOn(writing("packages/very/nested/lib/trueup.config.ts"))).not.toBe("ask");
    expect(await decisionOn(writing("packages/dist/lib/trueup.config.ts"))).not.toBe("ask");
  });

  it("lets the first rulebook of a package through once the root names its folder and leaves rulebooks open", async () => {
    put("trueup.config.ts", ROOT_RULEBOOK.replace('protect: ["CLAUDE.md"]', 'protect: { except: ["packages/**"] }'));
    const ahead = await answerTo(writing("packages/lib/nested/trueup.config.ts", PACKAGE_RULEBOOK));

    expect(await decisionOn(writing("packages/fresh/trueup.config.ts", PACKAGE_RULEBOOK))).toBe("none");
    expect(ahead.hookSpecificOutput?.permissionDecision).toBe("deny");
    expect(ahead.hookSpecificOutput?.permissionDecisionReason).toContain("- Name its folder under `members`");
  });

  it("says nothing about reading while every rulebook can be read", async () => {
    const answer = await answerTo(writing("trueup.config.ts"));

    expect(answer).not.toHaveProperty("systemMessage");
    expect(answer.hookSpecificOutput).not.toHaveProperty("additionalContext");
  });
});

describe("the settings that run the guard", () => {
  it("are protected at the root and in each package, before the files exist too", async () => {
    const held = [
      ".claude/settings.json",
      ".claude/settings.local.json",
      ".Claude/Settings.json",
      "packages/app/.claude/settings.json",
      "packages/fresh/.claude/settings.local.json",
    ];
    const free = [".claude/commands/ship.md", "settings.json", "notes/.claude/settings.json"];
    const decided = (paths: readonly string[], permission_mode: string): Promise<string[]> =>
      Promise.all(paths.map((path) => decisionOn({ ...writing(path), permission_mode })));

    expect(await decided(held, "default")).toEqual(held.map(() => "ask"));
    expect(await decided(held, "auto")).toEqual(held.map(() => "deny"));
    expect(await decided(free, "auto")).toEqual(free.map(() => "none"));
  });
});

describe("a path in other letter case", () => {
  it("is protected before the file exists, wherever it would open as a protected one", async () => {
    expect(await decisionOn(writing("claude.md")), "listed under protect").toBe("ask");
    expect(await decisionOn(writing("Trueup.Baseline.json"))).toBe("ask");
    expect(await decisionOn(writing("packages/fresh/Trueup.config.ts"))).toBe("ask");

    rmSync(inProject("trueup.config.ts"));
    expect(await decisionOn(writing("TRUEUP.config.ts")), "while no root rulebook is left").toBe("ask");
  });

  it.skipIf(!existsSync(tmpdir().toUpperCase()))("is the file the disk opens for it", async () => {
    const shouted = join(dirname(PROJECT), basename(PROJECT).toUpperCase());

    expect(await decisionOn(writing("PACKAGES/Lib/trueup.config.ts"))).toBe("ask");
    expect(await decisionOn(writing(join(shouted, "CLAUDE.md")))).toBe("ask");
    expect(await decisionOn(writing(join(shouted, ORDINARY), REACHES_DOMAIN))).toBe("deny");
    expect(await decisionOn(writing("packages/lib/SRC/Engine/added.ts", REACHES_DOMAIN))).toBe("deny");
  });
});

describe("the root rulebook itself cannot be read", () => {
  it("[unread-rulebook/root-unread] says that no file is protected, and protects none", async () => {
    breakRoot();

    const paths = ["CLAUDE.md", "trueup.config.ts", "trueup.baseline.json", ORDINARY];
    const answers = await Promise.all(paths.map((path) => answerTo(writing(path))));

    for (const { hookSpecificOutput: result, systemMessage } of answers) {
      expect(result).not.toHaveProperty("permissionDecision");
      expect(result?.additionalContext).toContain("no file is protected");
      expect(systemMessage).toContain("no file is protected");
    }
  });

  it("[unread-rulebook/root-unread] says so from a package too, whose own rulebook never stands in for the root's", async () => {
    breakRoot();
    const opened = inProject("packages/lib");
    const { output } = await guardFor(opened, opened)(writing(ORDINARY));

    expect(JSON.parse(output).systemMessage).toContain("no file is protected");
  });

  it("promises the protection only while the root rulebook was read", async () => {
    breakPackage();

    expect((await answerTo(writing(ORDINARY))).systemMessage).toContain("still protected");
  });
});

describe("which root rulebook answers", () => {
  it("[unread-rulebook/own-root] is the project's, whichever folder the session is in", async () => {
    const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), "trueup-elsewhere-")));
    const folders = [PROJECT, inProject("packages/lib"), inProject("packages/lib/src/engine"), elsewhere];

    try {
      const edits = [writing("trueup.config.ts"), writing("CLAUDE.md"), writing(ORDINARY, REACHES_DOMAIN)];
      const decisions = await Promise.all(
        folders.map((cwd) => Promise.all(edits.map((edit) => decisionOn(edit, cwd)))),
      );

      expect(decisions).toEqual(folders.map(() => ["ask", "ask", "deny"]));

      const opened = inProject("packages/lib");
      const { output } = await guardFor(opened, opened)(writing("CLAUDE.md"));
      expect(JSON.parse(output).hookSpecificOutput.permissionDecision, "opened in a package").toBe("ask");
      expect(await decisionOn(regexReplacing("CLAUDE.md"), opened), "named from the root").toBe("ask");
    } finally {
      discard(elsewhere);
    }
  });

  it("[unread-rulebook/own-root] is never one an agent wrote into a folder and changed into", async () => {
    put("packages/lib/src/engine/trueup.config.ts", 'export default { zones: [{ name: "any", patterns: ["**"] }] };\n');
    const breaking = writing(ORDINARY, REACHES_DOMAIN);

    expect(await decisionOn(breaking, inProject("packages/lib/src/engine"))).toBe("deny");
  });
});
