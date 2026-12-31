import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { copyOfFixture, discard } from "../../support/fixtures.ts";
import { guardFor } from "../../support/guard.ts";

const ORDERS_READING = 'import { orderLabel } from "../shared/labels.js";\n\nexport const page = orderLabel;\n';

let PROJECT = "";

beforeEach(() => {
  PROJECT = copyOfFixture("guarded-readers");
});

afterEach(() => {
  discard(PROJECT);
});

const writing = async (path: string, content: string): Promise<string> => {
  const file = join(PROJECT, path);
  const { output } = await guardFor(PROJECT)({
    tool_name: "Write",
    tool_input: { file_path: file, content },
  });
  writeFileSync(file, content);
  return output;
};

describe("an edit that causes a finding in another file", () => {
  it("goes through, and tells the agent what it caused there and how to settle it", async () => {
    expect(JSON.parse(await writing("src/orders/page.ts", ORDERS_READING))).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        additionalContext: [
          "This edit goes through, but it causes a finding in another file.",
          "",
          "  no-value-is-declared-away-from-its-only-consumer  src/shared/labels.ts",
          "    declares orderLabel, used only by src/orders/page.ts",
          "  no-file-serves-two-readerships  src/shared/labels.ts",
          "    serves 2 readerships that never meet:",
          "    - cartLabel from src/cart",
          "    - orderLabel from src/orders",
          "",
          "Do this next:",
          "- If this edit is one step of a move, or another reader follows, go on.",
          "- If not, settle it now. Until then, the full check fails and any other edit of that file is refused.",
          "",
          "To see the remedy, run:",
          "  trueup --next=no-value-is-declared-away-from-its-only-consumer",
          "  trueup --next=no-file-serves-two-readerships",
        ].join("\n"),
      },
    });
  });

  it("is told of every check that counts who reads a file", async () => {
    const reading = (name: string, from: string): string =>
      `import { ${name} } from "${from}";\n\nexport const page = ${name};\n`;

    expect(await writing("src/orders/page.ts", reading("rate", "../shared/rate.js"))).toContain(
      "src/shared/rate.ts\\n    declares rate, used only by src/orders/page.ts, so the file",
    );
    expect(await writing("test/page.ts", reading("total", "../src/cart/total.js"))).toContain(
      "no-export-exists-only-for-a-test  src/cart/total.ts",
    );
    expect(await writing("src/cart/page.ts", reading("total", "./total.js"))).toContain(
      "no-test-reaches-an-internal  test/page.ts",
    );
  });

  it("is told of a cycle between zones when an import closes it or takes in one more zone", async () => {
    const TOTAL = 'import { total } from "../cart/total.js";\n';
    const PAGE = 'import { page } from "../orders/page.js";\n';
    const rate = "\nexport const rate = 1;\n";
    const CYCLE = "form an import cycle";

    const { additionalContext } = JSON.parse(await writing("src/shared/rate.ts", TOTAL + rate)).hookSpecificOutput;
    expect(additionalContext).toContain("another file.\n\n  no-value-is-declared-away-from-its-only-consumer  src/cart/total.ts\n");
    expect(additionalContext).toContain(
      [
        "\n\nThis edit goes through, but it causes a finding that no single file holds.",
        "",
        "  no-zones-form-a-cycle",
        `    zones cart and shared ${CYCLE}`,
        "",
        "Do this next:",
        "- If this edit is one step of a move, go on.",
        "- If not, settle it now. Until then, the full check fails.",
        "",
        "To see the remedy, run:",
        "  trueup --next=no-zones-form-a-cycle",
      ].join("\n"),
    );

    expect(await writing("src/orders/page.ts", ORDERS_READING.replaceAll("orderLabel", "cartLabel"))).toBe("");
    expect(await writing("src/shared/rate.ts", TOTAL + PAGE + rate)).toContain(`zones cart, orders and shared ${CYCLE}`);
    expect(await writing("src/shared/rate.ts", PAGE + rate)).toBe("");
  });

  it("stays silent when the finding stood before, or came from a reader that left", async () => {
    await writing("src/orders/page.ts", ORDERS_READING);
    expect(await writing("src/orders/page.ts", `${ORDERS_READING}export const more = 1;\n`)).toBe("");
    expect(await writing("src/orders/list.ts", ORDERS_READING)).toBe("");

    const both =
      'import { cartLabel, orderLabel } from "../shared/labels.js";\n\nexport const page = [cartLabel, orderLabel];\n';
    expect(await writing("src/cart/page.ts", both)).toBe("");
    expect(await writing("src/cart/page.ts", "export const page = 1;\n")).toBe("");
  });

  it("stays silent on a check that waits for the full check", async () => {
    const config = join(PROJECT, "trueup.config.ts");
    const waiting =
      '  deferAtWrite: ["no-value-is-declared-away-from-its-only-consumer", "no-file-serves-two-readerships"],\n});';
    writeFileSync(config, readFileSync(config, "utf8").replace("});", waiting));

    expect(await writing("src/orders/page.ts", ORDERS_READING)).toBe("");
  });
});

describe("a file refused for who reads it", () => {
  const LABELS = 'export const cartLabel = "Basket";\nexport const orderLabel = "Orders";\n';
  const ORDER = /<order>(.*?)<\/order>/g;

  const ordersNamed = (output: string): readonly (string | undefined)[] =>
    [...output.matchAll(ORDER)].map(([, order]) => order);

  it("names the file to write first, and passes once that file is there", async () => {
    await writing("src/orders/page.ts", ORDERS_READING);

    const refused = await writing("src/shared/labels.ts", LABELS);
    expect(JSON.parse(refused).hookSpecificOutput.permissionDecision).toBe("deny");
    expect(ordersNamed(refused)).toEqual([
      "If another file will use it too, write that file first, then repeat this edit.",
      "If another file will read both groups, write that file first, then repeat this edit.",
    ]);

    const both =
      'import { cartLabel, orderLabel } from "../shared/labels.js";\n\nexport const all = [cartLabel, orderLabel];\n';
    await writing("src/cart/all.ts", both);
    expect(await writing("src/shared/labels.ts", LABELS)).toBe("");
  });

  it("is not told to repeat an edit that has landed already", async () => {
    await writing("src/orders/page.ts", ORDERS_READING);

    const { output } = await guardFor(PROJECT)({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__serena__replace_symbol_body",
      tool_input: { relative_path: "src/shared/labels.ts", body: "" },
    });
    expect(output).toContain("no-value-is-declared-away-from-its-only-consumer");
    expect(ordersNamed(output)).toEqual([]);
  });
});
