import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXIT_BAD_USAGE, EXIT_NO_CONFIG } from "../../../src/cli/command.ts";
import { explainIn } from "../../support/explain.ts";
import { copyOfFixture, discard, fixtureAt, nowhere } from "../../support/fixtures.ts";
import { messagesFor } from "../../support/report.ts";

const HOMES = fixtureAt("homes");

const COLOCATION = "no-value-is-declared-away-from-its-only-consumer";

const explain = (...argv: string[]) => explainIn(HOMES, argv);

const DOMAIN = "--needs=src/domain/thing.ts";

describe("placing a file that does not exist yet", () => {
  it("names the one zone that may reach what it needs and be reached by what reads it", async () => {
    const { output } = await explain(DOMAIN, "--read-by=src/ui/screen.ts");

    expect(output).toBe(
      [
        "<new-file>",
        "<reaches>",
        "* domain",
        "</reaches>",
        "<read-by>",
        "* ui",
        "</read-by>",
        "<may-live>",
        "* api, at src/api",
        "</may-live>",
        "</new-file>",
        "",
      ].join("\n"),
    );
  });

  it("says what a zone is for beside the place, when the rulebook describes that zone", async () => {
    const { output } = await explainIn(fixtureAt("activated"), ["--read-by=src/domain/order.ts"]);

    expect(output).toContain("\n* domain, at src/domain: What a warrant is.\n");
    expect(output).toContain("\n* shared, at src/shared\n");
  });

  it("offers every zone that may reach it while nothing reads it yet", async () => {
    const { output } = await explain(DOMAIN);

    expect(output).toBe(
      [
        "<new-file>",
        "<reaches>",
        "* domain",
        "</reaches>",
        "<read-by>none</read-by>",
        "<may-live>",
        "* entry",
        "* api, at src/api",
        "* store, at src/store",
        "* domain, at src/domain",
        "* mail, at src/mail",
        "</may-live>",
        "</new-file>",
        "",
      ].join("\n"),
    );
  });

  it("names the directory in the pattern of a zone without files, and none when that pattern is a single file", async () => {
    const { output } = await explain(DOMAIN);

    expect(output).toContain("* entry\n");
    expect(output).toContain("* mail, at src/mail\n");
  });

  it("picks the shallowest directory a zone holds, not the first one discovery returns", async () => {
    expect((await explain(DOMAIN)).output).toContain("* store, at src/store\n");
  });

  it("exits clean, since a question about a file is not a finding", async () => {
    expect((await explain(DOMAIN)).code).toBe(0);
  });

  it("takes several needs from one flag, comma separated, and names their zones once", async () => {
    expect((await explain("--needs=src/api/client.ts,src/store/db.ts,src/store/adapters/pg.ts")).output).toContain(
      ["<reaches>", "* api", "* store", "</reaches>"].join("\n"),
    );
  });

  it("answers from the readers alone when nothing is named that it needs", async () => {
    const { output } = await explain("--read-by=src/ui/screen.ts");

    expect(output).toContain("<reaches>none</reaches>");
    expect(output).toContain("* ui, at src/ui\n");
    expect(output).toContain("* api, at src/api\n");
  });

  it("counts a reader that is not written yet by the zone its path falls into", async () => {
    const written = await explain(DOMAIN, "--read-by=src/ui/screen.ts");

    expect(await explain(DOMAIN, "--read-by=src/ui/cart/page.ts")).toEqual(written);
  });
});

describe("a file no zone can hold", () => {
  it("says so and offers a new zone when nothing would read back into what it reaches", async () => {
    const { output } = await explain("--needs=src/api/client.ts,src/store/db.ts");

    expect(output).toBe(
      [
        "<new-file>",
        "<reaches>",
        "* api",
        "* store",
        "</reaches>",
        "<read-by>none</read-by>",
        "<may-live>",
        "nowhere",
        "no zone may reach api and store at once, and a zone that may would close no cycle",
        "declare one, named for what it holds rather than for being shared",
        "</may-live>",
        "</new-file>",
        "",
      ].join("\n"),
    );
  });

  it("names the readers too when they are what no zone can serve", async () => {
    const between = "--read-by=src/ui/screen.ts,src/store/db.ts";

    expect((await explain(between)).output).toContain("no zone may be read by ui and store at once, and");
    expect((await explain("--needs=src/api/client.ts", "--read-by=src/store/db.ts")).output).toContain(
      "no zone may reach api and be read by store at once, and",
    );
  });

  it("refuses to offer a zone that would close a cycle, and says which reach closes it", async () => {
    const { output } = await explain("--needs=src/ui/screen.ts", "--read-by=src/domain/thing.ts");

    expect(output).toBe(
      [
        "<new-file>",
        "<reaches>",
        "* ui",
        "</reaches>",
        "<read-by>",
        "* domain",
        "</read-by>",
        "<may-live>",
        "nowhere",
        "a zone reaching ui and read by domain would close a cycle, because ui already reaches domain",
        "this is two files rather than one: split it along the zones it reaches",
        "</may-live>",
        "</new-file>",
        "",
      ].join("\n"),
    );

    const reasonFor = async (needs: string, readBy: string): Promise<readonly string[]> =>
      (await explain(`--needs=${needs}`, `--read-by=${readBy}`)).output.split("\n").filter((line) => /close a cycle|two files/.test(line));

    expect(await reasonFor("src/store/db.ts,src/ui/screen.ts", "src/api/client.ts")).toEqual([
      "a zone reaching store and ui and read by api would close a cycle, because ui already reaches api",
      "this is two files rather than one: split it along the zones it reaches",
    ]);
    expect(await reasonFor("src/ui/screen.ts", "src/api/client.ts,src/store/db.ts")).toEqual([
      "a zone reaching ui and read by api and store would close a cycle, because ui already reaches api",
      "this is two files rather than one: split it along the zones it reaches",
    ]);
    expect(await reasonFor("src/domain/thing.ts", "src/domain/thing.ts,src/ui/screen.ts")).toEqual([
      "a zone reaching domain and read by domain and ui would close a cycle, because domain would both read it and be read by it",
      "this is two files rather than one: split it along the zones that read it",
    ]);
    expect(await reasonFor("src/ui/screen.ts,src/store/db.ts", "src/ui/screen.ts")).toEqual([
      "a zone reaching ui and store and read by ui would close a cycle, because ui would both read it and be read by it",
      "this is two files rather than one: split it along the zones it reaches",
    ]);
  });
});

describe("a rulebook that turns colocation on", () => {
  const colocated = async (...argv: string[]): Promise<string> =>
    (await explainIn(HOMES, argv, join(HOMES, "colocated.config.ts"))).output;

  it("offers only the homes the colocation check accepts, and says what it reports in the others", async () => {
    const question = ["--needs=src/api/client.ts", "--read-by=src/ui/screen.ts"];

    expect(await colocated(...question)).toBe(
      [
        "<new-file>",
        "<reaches>",
        "* api",
        "</reaches>",
        "<read-by>",
        "* ui",
        "</read-by>",
        "<may-live>",
        "* ui, at src/ui",
        "</may-live>",
        "<reported>",
        `* api: ${COLOCATION}  declares it, used only by src/ui/screen.ts, so the file is in the wrong directory rather than the declaration`,
        "</reported>",
        "</new-file>",
        "",
      ].join("\n"),
    );
    expect((await explain(...question)).output).toContain(
      ["<may-live>", "* ui, at src/ui", "* api, at src/api", "</may-live>", "</new-file>"].join("\n"),
    );
  });

  it("says of a planned file what the check says once it is written", async () => {
    const said = await colocated("--needs=src/api/client.ts", "--read-by=src/ui/screen.ts");
    const written = copyOfFixture("homes");
    try {
      const importing = (name: string, from: string, own: string): string =>
        `import { ${name} } from "${from}";\n\nexport const ${own} = (): string => ${name}();\n`;
      writeFileSync(join(written, "src/api/it.ts"), importing("fetched", "./client.js", "it"));
      writeFileSync(join(written, "src/ui/screen.ts"), importing("it", "../api/it.js", "screen"));

      const messages = await messagesFor(join(written, "colocated.config.ts"), COLOCATION);
      expect(messages).toContain("declares it, used only by src/ui/screen.ts");
      expect(said).toContain(`* api: ${COLOCATION}  ${messages}\n`);
    } finally {
      discard(written);
    }
  });

  it("keeps a home whose only reader may not reach what the file needs", async () => {
    const question = [DOMAIN, "--read-by=src/ui/screen.ts"];

    expect(await colocated(...question)).toBe((await explain(...question)).output);
  });

  it("reads two files of one isolation island as one reader of a shared zone", async () => {
    const output = await colocated("--read-by=src/store/db.ts,src/store/adapters/pg.ts");

    expect(output).toContain("<read-by>\n* store\n</read-by>\n<may-live>\n* store, at src/store\n</may-live>");
    expect(output).toContain(`* mail: ${COLOCATION}  declares it, used only by src/store (2 files), so`);
  });

  it("asks for a new zone when each home would keep one reader outside it", async () => {
    expect(await colocated("--read-by=src/ui/screen.ts,src/api/client.ts")).toContain(
      [
        "nowhere",
        "colocation reports it in every zone that may hold it, because only one other zone reads it there",
        "declare one, named for what it holds rather than for being shared",
        "</may-live>",
        "<reported>",
        `* api: ${COLOCATION}  declares it, used outside its zone only by src/ui/screen.ts, and inside its zone as well`,
        "</reported>",
      ].join("\n"),
    );
  });

  it("asks for a second reader when a role silences the other one, since no zone closes that", async () => {
    expect(await colocated("--read-by=src/main.ts,src/api/client.ts")).toContain(
      [
        "nowhere",
        "only api counts as a reader, so colocation reports this file in every other zone, and entry may not reach api",
        "give what entry does with it a home in a zone without a role, so a second zone reads it",
        "</may-live>",
        "<reported>",
        `* domain: ${COLOCATION}  declares it, used only by src/api/client.ts, so`,
      ].join("\n"),
    );
  });

  it("offers a helper only tests read the zones with the tests role, and asks for one when none will do", async () => {
    const tested = async (...argv: string[]): Promise<string> =>
      (await explainIn(HOMES, argv, join(HOMES, "tested.config.ts"))).output;

    expect(await tested("--read-by=src/ui/screen.ts")).toContain(
      [
        "<may-live>",
        "* ui, at src/ui",
        "</may-live>",
        "<reported>",
        "* domain: no-export-exists-only-for-a-test  exports it, which only tests use",
        "</reported>",
      ].join("\n"),
    );
    expect(await tested("--read-by=src/ui/screen.ts,src/store/db.ts")).toContain(
      [
        "nowhere",
        "only tests read it, so colocation reports it in every zone without the tests role",
        "declare one with that role",
        "</may-live>",
      ].join("\n"),
    );
  });

  it("asks to hand over what the only reader may not reach, and names homes with one reason together", async () => {
    expect(await colocated(DOMAIN, "--read-by=src/store/db.ts")).toContain(
      [
        "nowhere",
        "only store counts as a reader, so colocation reports this file in every other zone, and store may not reach domain",
        "keep in store what only it uses, and hand it what comes from domain as an argument",
        "</may-live>",
        "<reported>",
        `* api and mail: ${COLOCATION}  declares it, used only by src/store/db.ts, so`,
      ].join("\n"),
    );
    expect(await colocated(`${DOMAIN},src/api/client.ts`, "--read-by=src/store/db.ts")).toContain(
      "hand it what comes from domain as an argument",
    );
  });
});

describe("a rulebook that limits the files of a directory", () => {
  it("offers a subdirectory of a full one, and asks for room where a subdirectory would leave the zone", async () => {
    expect((await explainIn(HOMES, [DOMAIN], join(HOMES, "limited.config.ts"))).output).toContain(
      [
        "<may-live>",
        "* tools, at ., which is full, so move a file out of it first",
        "* entry",
        "* api, at src/api, which is full, so move a file out of it first",
        "* store, in a subdirectory of src/store, because src/store is full",
        "* domain, in a subdirectory of src/domain, because src/domain is full",
        "* mail, at src/mail",
        "</may-live>",
      ].join("\n"),
    );
  });
});

describe("arguments the placement question cannot use", () => {
  it("names the path no zone covers rather than answering from the rest", async () => {
    const { code, output } = await explain("--needs=src/domain/thing.ts,src/nowhere/loose.ts");

    expect(code).toBe(EXIT_BAD_USAGE);
    expect(output).toContain("no zone covers src/nowhere/loose.ts");
    expect(output).toContain("Name a file this analysis reads");
    expect((await explain("--read-by=src/ui/notes.md")).output).toContain("no zone covers src/ui/notes.md");
  });

  it("refuses a name beside the flags, since the two ask different questions", async () => {
    const { code, output } = await explain("src/api/client.ts#fetched", DOMAIN);

    expect(code).toBe(EXIT_BAD_USAGE);
    expect(output).toContain("a name and the flags answer different questions, so give one or the other\nusage: ");
  });

  it("still refuses a flag it does not know", async () => {
    expect((await explain("--needs-everything=x")).code).toBe(EXIT_BAD_USAGE);
  });

  it("says there is no rulebook instead of answering from nothing", async () => {
    const { code, output } = await nowhere((cwd) => explainIn(cwd, [DOMAIN]));

    expect(code).toBe(EXIT_NO_CONFIG);
    expect(output).toContain("no trueup.yaml or trueup.config.ts found");
  });
});
