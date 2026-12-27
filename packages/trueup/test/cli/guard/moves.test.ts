import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runCli } from "../../../src/cli/main.ts";
import { copyOfFixture, discard } from "../../support/fixtures.ts";
import { guardFor } from "../../support/guard.ts";

const COPIED =
  'export const label = (parts: readonly string[]): string =>\n  parts.map((part) => part.trim()).join("-");\n';

const GAP = 'import { nope } from "./nowhere.js";\n\nexport const gap = nope;\n';

let PROJECT = "";

beforeEach(() => {
  PROJECT = copyOfFixture("guarded-move");
});

afterEach(() => {
  discard(PROJECT);
});

const proposing = (path: string, content: string) =>
  guardFor(PROJECT)({ tool_name: "Write", tool_input: { file_path: join(PROJECT, path), content } });

const setting = (line: string): void => {
  const config = join(PROJECT, "trueup.config.ts");
  writeFileSync(config, readFileSync(config, "utf8").replace("});", `  ${line},\n});`));
};

const deferring = (claims: readonly string[]): void => setting(`deferAtWrite: ${JSON.stringify(claims)}`);

const refusalFor = async (path: string, content: string): Promise<string> => {
  const { output } = await proposing(path, content);
  return JSON.parse(output).hookSpecificOutput.permissionDecisionReason;
};

const landing = async (path: string, content: string): Promise<void> => {
  expect((await proposing(path, content)).output).toBe("");
  writeFileSync(join(PROJECT, path), content);
};

describe("a declaration on its way from one file to another", () => {
  it("lets the new file through and tells the agent alone which copies have to go next", async () => {
    const both = `${COPIED}export const longest = (parts: readonly string[]): number => Math.max(...parts.map(({ length }) => length));\n`;
    writeFileSync(join(PROJECT, "src/one.ts"), both);

    const { output } = await proposing("src/shared.ts", both);

    expect(JSON.parse(output)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        additionalContext: [
          "This new file goes through, but it holds a copy of something that stands in another file.",
          "",
          "  declares longest, which is written the same way in src/one.ts",
          "  declares label, which is written the same way in src/one.ts",
          "",
          "Do this next:",
          "- If you are moving it, delete the other copy now. Until then, an edit that leaves the copy in this file is refused.",
          "- If you are not, keep one copy and import it.",
          "- If a test works out an expected value with it, write that value out in the test instead. Importing it would compare the code with itself.",
        ].join("\n"),
      },
    });
  });

  it("still refuses a second copy landing in a file that already exists", async () => {
    expect(await refusalFor("src/two.ts", COPIED)).toContain("no-declaration-is-written-twice");
  });

  it("moves into an existing file when the copy goes first and the import last", async () => {
    const caller = 'export const joined = label(["a"]);\n';
    const importing = `import { label } from "./two.js";\n\n${caller}`;
    writeFileSync(join(PROJECT, "src/one.ts"), `${COPIED}${caller}`);

    expect(await refusalFor("src/one.ts", importing)).toContain("every-imported-name-is-exported");

    await landing("src/one.ts", caller);
    await landing("src/two.ts", `${COPIED}export const kept = 1;\n`);
    await landing("src/one.ts", importing);
  });

  it("reports the copy once it is written, so half a move is not taken for a finished one", async () => {
    writeFileSync(join(PROJECT, "src/shared.ts"), COPIED);

    const { output } = await guardFor(PROJECT)({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: join(PROJECT, "src/shared.ts") },
    });

    expect(JSON.parse(output).hookSpecificOutput.additionalContext).toContain("no-declaration-is-written-twice");
  });

  it("holds every other rule over the new file, so this is one claim and not a way in", async () => {
    expect(await refusalFor("src/shared.ts", GAP)).toContain("every-import-resolves");
  });
});

describe("a new file that other files import already", () => {
  it("is judged with those readers at the write, not one step later by the full check", async () => {
    setting("readerships: true");
    for (const reader of ["cart", "orders"]) {
      mkdirSync(join(PROJECT, "src", reader));
      const page = `import { ${reader} } from "../labels.js";\n\nexport const page = ${reader};\n`;
      writeFileSync(join(PROJECT, "src", reader, "page.ts"), page);
    }

    const reason = await refusalFor("src/labels.ts", "export const cart = 1;\nexport const orders = 2;\n");

    expect(reason).toContain("no-file-serves-two-readerships");
    expect(reason).toContain("cart from src/cart");
  });
});

describe("a claim the rulebook defers to the full check", () => {
  it("lets a new file and an edit through on that claim, and still refuses on one it does not list", async () => {
    deferring(["every-import-resolves"]);

    expect((await proposing("src/shared.ts", GAP)).output).toBe("");
    expect((await proposing("src/two.ts", GAP)).output).toBe("");
    expect(await refusalFor("src/two.ts", COPIED)).toContain("no-declaration-is-written-twice");
  });

  it("says nothing of a copy in a new file when copies wait for the full check", async () => {
    deferring(["no-declaration-is-written-twice"]);

    expect((await proposing("src/shared.ts", COPIED)).output).toBe("");
  });

  it("names a deferred claim the run never makes, since the guard then refuses it as if unlisted", async () => {
    deferring(["every-import-resolves", "no-such-claim"]);

    let output = "";
    await runCli({ cwd: PROJECT, argv: [], write: (line) => (output += `${line}\n`) });

    expect(output).toContain("deferAtWrite names no-such-claim");
    expect(output).not.toContain("deferAtWrite names every-import-resolves");
  });
});
