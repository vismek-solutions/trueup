import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { explainIn, LANDING, saidBy } from "../../support/explain.ts";

const landing = (target: string) => saidBy(LANDING, target);

const lines = (...said: string[]): string => said.join("\n");

const NOTHING = "nothing it imports becomes a finding of its own once it lands";

const opened = (names: string): string => `once it lands these become findings of their own: ${names}\n`;

describe("what the imports that follow a move would cost where it lands", () => {
  it("names the import that would be left with one foreign reader, since that is a new finding", async () => {
    expect(await landing("src/lib/cart.ts#cartFor")).toContain(opened("sessionFor"));
  });

  it("names none of them in a project that has the colocation check switched off", async () => {
    const { output } = await explainIn(LANDING, ["src/lib/cart.ts#cartFor"], join(LANDING, "unjudged.config.ts"));

    expect(output).toContain(NOTHING);
  });

  it("says so when an import keeps a reader at home, so the move costs nothing there", async () => {
    expect(await landing("src/lib/cart.ts#stays")).toContain(NOTHING);
  });

  it("counts neither the zone that declares the import nor a zone with a role, and leaves alone one already read from a single zone", async () => {
    expect(await landing("src/lib/note.ts#note")).toContain(opened("markFor"));
  });

  it("counts the zone it leaves as a reader still, when a declaration staying behind reads the same import", async () => {
    expect(await landing("src/lib/basket.ts#basketFor")).toContain(NOTHING);
  });

  it("prices nothing for an import that declares no symbol here, a package or a whole module", async () => {
    expect(await landing("src/lib/stamp.ts#stamp")).toContain(
      lines("<follows>", "* ../store/bag.js", "* node:os", NOTHING),
    );
  });

  it("names a module that is awaited or named in place by a type, which no name in the file stands for", async () => {
    expect(await landing("src/lib/slip.ts#slipFor")).toContain(
      lines("<follows>", "* ../store/bag.js", "* ../store/slip.js", "nothing"),
    );
    expect(await landing("src/lib/slip.ts#labelFor")).not.toContain("* ../store/bag.js");
  });

  it("prices nothing for a type, since the colocation check never reports one", async () => {
    expect(await landing("src/lib/slip.ts#slipFor"), "named in place").toContain(NOTHING);
    expect(await landing("src/lib/slip.ts#labelFor"), "imported like a value").toContain(NOTHING);
    expect(await landing("src/lib/slip.ts#tillFor"), "a class read as a type").toContain(NOTHING);
    expect(await landing("src/lib/slip.ts#sealFor"), "a value that shares its name with a type").toContain(
      opened("Seal"),
    );
  });

  it("does not count a zone that reads the import only as a type, as the colocation check does not either", async () => {
    expect(await landing("src/lib/stub.ts#stubFor")).toContain(opened("Stub"));
  });

  it("counts the parts of a zone that are kept apart, when the import comes from a layer shared by them", async () => {
    expect(await landing("src/lib/pins.ts#badged"), "lands in the part that reads the import").toContain(
      opened("badge"),
    );
    expect(await landing("src/lib/pins.ts#ribboned"), "lands in another part").toContain(NOTHING);
    expect(await landing("src/lib/pins.ts#clasped"), "lands above both parts").toContain(NOTHING);
  });

  it("prices nothing without a single zone to land in, and says whether two zones read it or none", async () => {
    expect(await landing("src/lib/shared.ts#shared")).toContain(
      "more than one zone reads this, so where it would land is not settled",
    );
    expect(await landing("src/app/desk.ts#desk")).toContain(
      "no other zone counts as a reader of this, so it has nowhere to land",
    );
  });

  it("stays quiet when nothing follows, rather than pricing an empty list", async () => {
    const said = await landing("src/store/session.ts#tokenFor");

    expect(said).toContain("<follows>none</follows>");
    expect(said).not.toContain("once it lands");
  });
});
