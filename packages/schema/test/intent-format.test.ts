import { readFileSync } from "node:fs";
import { Ajv } from "ajv";
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { type ParsedIntent, parseIntent } from "../src/index.ts";

const FILE = ".intents/checkout.yaml";

const CLAIM = { id: "discount-once", says: "A discount code is taken off once.", check: "test" };

const INTENT = {
  intent: "checkout",
  goal: "A shopper pays the price they were shown.",
  covers: ["src/checkout/**"],
  claims: [CLAIM],
};

const claiming = (changed: object): object => ({ ...INTENT, claims: [{ ...CLAIM, ...changed }] });

const without = (key: keyof typeof INTENT): object =>
  Object.fromEntries(Object.entries(INTENT).filter(([name]) => name !== key));

const ACCEPTED: Readonly<Record<string, unknown>> = {
  "no format": INTENT,
  "format 1": { format: 1, ...INTENT },
  about: { ...INTENT, about: "The basket page shows a total.\nThe card is charged that total.\n" },
  "a claim for a person": claiming({ check: "person" }),
  "the longest texts": {
    ...claiming({ id: "c".repeat(100), says: "s".repeat(1000) }),
    intent: "i".repeat(100),
    goal: "😀".repeat(1000),
  },
};

const REFUSED: Readonly<Record<string, unknown>> = {
  "an empty file": null,
  "a list": [INTENT],
  "a newer format": { ...INTENT, format: 2 },
  "format 0": { ...INTENT, format: 0 },
  "half a format": { ...INTENT, format: 1.5 },
  "a format in quotes": { ...INTENT, format: "1" },
  "an empty format": { ...INTENT, format: null },
  "an unknown key": { ...INTENT, owner: "me" },
  "no name": without("intent"),
  "a name with a space": { ...INTENT, intent: "sign in" },
  "a name in upper case": { ...INTENT, intent: "Checkout" },
  "a name with two hyphens": { ...INTENT, intent: "check--out" },
  "a name that is too long": { ...INTENT, intent: "i".repeat(101) },
  "no goal": without("goal"),
  "a blank goal": { ...INTENT, goal: " " },
  "a goal that is too long": { ...INTENT, goal: "g".repeat(1001) },
  "an empty about": { ...INTENT, about: null },
  "a blank about": { ...INTENT, about: " " },
  "no covers": without("covers"),
  "covers without a path": { ...INTENT, covers: [] },
  "covers that is no list": { ...INTENT, covers: "src/checkout/**" },
  "covers with a number": { ...INTENT, covers: ["src/checkout/**", 3] },
  "no claims": without("claims"),
  "an empty list of claims": { ...INTENT, claims: [] },
  "a claim that is no mapping": { ...INTENT, claims: ["A discount code is taken off once."] },
  "a claim with an unknown key": claiming({ command: "rm" }),
  "a claim with a bad id": claiming({ id: "Discount" }),
  "a claim with an id that is too long": claiming({ id: "c".repeat(101) }),
  "a claim with the reserved id": claiming({ id: "technical" }),
  "a claim that says nothing": claiming({ says: "" }),
  "a claim that says too much": claiming({ says: "s".repeat(1001) }),
  "a claim with an unknown check": claiming({ check: "maybe" }),
  "a goal with a NUL character": { ...INTENT, goal: "A shopper\0 pays." },
  "an about with half an emoji": { ...INTENT, about: "It rains \ud83d." },
  "a path with a NUL character": { ...INTENT, covers: ["src/\0/**"] },
  "a claim with half an emoji": claiming({ says: "\ude00 is taken off once." }),
};

const read = (written: unknown): ParsedIntent => parseIntent(FILE, stringify(written));

const isFit = (written: unknown): boolean => {
  const parsed = read(written);
  return parsed.kind === "valid" && parsed.unfit.length === 0;
};

describe("the format of an intent file", () => {
  it("is the same for the schema and for the reader", () => {
    const schema = JSON.parse(readFileSync(new URL("../schemas/intent.schema.json", import.meta.url), "utf8"));
    const fits = new Ajv().compile(schema);
    const refusedBy = (takes: (written: unknown) => boolean): readonly string[] =>
      Object.entries({ ...ACCEPTED, ...REFUSED })
        .filter(([, written]) => !takes(written))
        .map(([name]) => name);

    expect(refusedBy((written) => fits(written))).toEqual(Object.keys(REFUSED));
    expect(refusedBy(isFit)).toEqual(Object.keys(REFUSED));
  });

  it("names only the format of a file that a newer version wrote", () => {
    expect(read({ format: 2, promises: [] })).toEqual({ kind: "newer", format: 2, reads: 1 });
  });

  it("asks for a number when the format is something else", () => {
    const fix = "write format: 1, or remove the line";
    expect(read({ ...INTENT, format: "1" })).toEqual({
      kind: "invalid",
      problems: [{ file: FILE, line: 9, says: '"format" is not the number of a format', fix }],
    });
  });

  it("hands over an intent it could read together with what is wrong with it", () => {
    expect(read(claiming({ id: "technical" }))).toMatchObject({
      kind: "valid",
      intent: { id: "checkout" },
      unfit: [{ file: FILE, says: expect.stringContaining("no claim can have this id") }],
    });
  });
});
