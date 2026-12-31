import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { baselinePathIn } from "../../src/adapters/baseline-file.ts";
import { loadConfig, resolveInclude } from "../../src/config/load.ts";
import { messageOf } from "../../src/config/specifiers.ts";
import { EXIT_BAD_RULEBOOK } from "../../src/cli/command.ts";
import { runCli } from "../../src/cli/main.ts";
import { runActivate } from "../../src/cli/activate/run.ts";
import { copyOfFixture, discard, fixtureAt } from "../support/fixtures.ts";

const SPLIT = fixtureAt("split-rulebook");
const BROKEN = fixtureAt("broken-rulebook");

const spoken = async (cwd: string): Promise<readonly string[]> => {
  const lines: string[] = [];
  await runCli({ cwd, argv: ["--dots"], write: (line) => lines.push(line) });
  return lines.join("\n").split("\n");
};

describe("a rulebook split across files", () => {
  it("carries the rules its siblings declared into the run", async () => {
    const { config } = await loadConfig(join(SPLIT, "trueup.config.ts"));

    expect((config.rules ?? []).map((rule) => rule.name)).toEqual([
      "from-a-sibling-file",
      "from-an-emitted-module",
    ]);
  });
});

describe("a rulebook that will not load", () => {
  it("says so, and says what it means, rather than printing a stack trace", async () => {
    const said = await spoken(BROKEN);

    expect(said[0]).toBe("the rulebook was found but could not be read, so nothing was checked");
    expect(said[2]).toBe("  Until it loads, every rule it declares is off, and no run will say so.");
  });

  it("names the rulebook and keeps the reason the import actually gave", async () => {
    const said = (await spoken(BROKEN)).join("\n");

    expect(said).toContain(join(BROKEN, "trueup.config.ts"));
    expect(said).toContain("no-such-sibling.js");
  });

  it("reports its own exit code, so a clean run cannot be mistaken for one", async () => {
    const code = await runCli({ cwd: BROKEN, argv: ["--dots"], write: () => undefined });

    expect(code).toBe(EXIT_BAD_RULEBOOK);
  });

  it("keeps the failure it caught attached, so the stack it came from is not lost", async () => {
    const failure = await loadConfig(join(BROKEN, "trueup.config.ts")).catch((caught: unknown) => caught);

    expect((failure as Error).cause).toBeInstanceOf(Error);
  });

  it("refuses the same way from a command that only reads the rulebook", async () => {
    const lines: string[] = [];
    const code = await runActivate({ cwd: BROKEN, argv: [], write: (line) => lines.push(line) });

    expect(code).toBe(EXIT_BAD_RULEBOOK);
    expect(lines[0]).toContain("could not be read");
  });
});

describe("a baseline that will not load", () => {
  it("ends the run the way a broken rulebook does, never as a failed check", async () => {
    const project = copyOfFixture("guarded");
    const baseline = baselinePathIn(project);
    writeFileSync(baseline, '<<<<<<< HEAD\n{ "entries": [] }\n');

    try {
      const lines: string[] = [];
      const code = await runCli({ cwd: project, argv: ["--dots"], write: (line) => lines.push(line) });

      expect(code).toBe(EXIT_BAD_RULEBOOK);
      expect(lines[0]).toBe("the baseline was found but could not be read, so nothing was checked");
      expect(lines[1]).toContain(baseline);
    } finally {
      discard(project);
    }
  });
});

const refusalFor = async (fixture: string): Promise<string> =>
  loadConfig(join(fixtureAt(fixture), "trueup.config.ts")).then(
    () => "",
    (failure: unknown) => (failure instanceof Error ? failure.message : String(failure)),
  );

describe("a rulebook this tool cannot make sense of", () => {
  it("refuses a file that exports its configuration under any name but default", async () => {
    expect(await refusalFor("no-default-export")).toBe(
      `${join(fixtureAt("no-default-export"), "trueup.config.ts")} has no default-exported configuration object`,
    );
  });

  it("refuses a root that names neither zones nor members, which would govern nothing", async () => {
    expect(await refusalFor("zoneless-root")).toBe(
      `${join(fixtureAt("zoneless-root"), "trueup.config.ts")} declares no zones`,
    );
  });

  it("refuses a file whose default export is null, which is an object to `typeof` alone", async () => {
    expect(await refusalFor("null-default")).toBe(
      `${join(fixtureAt("null-default"), "trueup.config.ts")} has no default-exported configuration object`,
    );
  });

  it("refuses a name that is both a member and a zone, since a rule could mean either", async () => {
    expect(await refusalFor("name-clash")).toBe(
      "one is claimed more than once, by the member packages/one and a zone." +
        " Give a member another name under `memberNames` in the root configuration.",
    );
  });

  it("refuses two zones sharing a name, in a rulebook with no members to compare them against", async () => {
    expect(await refusalFor("zone-clash")).toBe("twice is claimed more than once, by 2 zones.");
  });
});

const refusalOf = async (config: object, packages: Readonly<Record<string, object>> = {}): Promise<string> => {
  const project = mkdtempSync(join(tmpdir(), "trueup-negated-"));
  const rulebook = join(project, "trueup.config.ts");
  writeFileSync(rulebook, `export default ${JSON.stringify(config)};\n`);
  for (const [folder, ofPackage] of Object.entries(packages)) {
    mkdirSync(join(project, folder), { recursive: true });
    writeFileSync(join(project, folder, "trueup.config.ts"), `export default ${JSON.stringify(ofPackage)};\n`);
  }

  try {
    await loadConfig(rulebook);
    return "";
  } catch (failure) {
    return messageOf(failure).replaceAll(rulebook, "the rulebook");
  } finally {
    discard(project);
  }
};

const refusalOfProtect = async (protect: unknown): Promise<string> =>
  refusalOf({ zones: [{ name: "app", patterns: ["src/**"] }], protect });

describe("two zones of a package that share a name", () => {
  it("are refused, since the role of one would open the files of the other", async () => {
    const door = { name: "app", patterns: ["src/index.ts"], role: "api" };
    const lib = { zones: [door, { name: "app", patterns: ["src/secret.ts"] }] };
    const web = { zones: [{ name: "app", patterns: ["src/**"] }] };
    const packages = { "packages/lib": lib, "packages/web": web };

    expect(await refusalOf({ members: ["packages/*"] }, packages)).toBe("lib/app is claimed more than once, by 2 zones.");
  });

  it("are refused when one of them is the door that trueup derives", async () => {
    const lib = { doorsFromExports: true, zones: [{ name: "api", patterns: ["src/**"] }] };

    expect(await refusalOf({ members: ["packages/*"] }, { "packages/lib": lib })).toMatch(
      /lib sets `doorsFromExports` and also names a zone api\. Give that zone another name/,
    );
  });
});

describe("a protect pattern that starts with an exclamation mark", () => {
  it("is refused in the list of held files, with the way to open a file instead", async () => {
    const said =
      "The exclamation mark turns a pattern around, so it would hold every other file." +
      " To leave a file open to an agent, name it under `except` without the mark.";

    expect(await refusalOfProtect(["docs/**", "!docs/drafts/**", "!CLAUDE.md"])).toBe(
      `the rulebook lists \`!docs/drafts/**\`, \`!CLAUDE.md\` in protect. ${said}`,
    );
    expect(await refusalOfProtect(["!CLAUDE.md"])).toBe(`the rulebook lists \`!CLAUDE.md\` in protect. ${said}`);
    expect(await refusalOfProtect({ paths: ["./!CLAUDE.md"] })).toBe(
      `the rulebook lists \`./!CLAUDE.md\` in protect.paths. ${said}`,
    );
  });

  it("is refused among the exceptions, where it would open every other file", async () => {
    const [paths, except] = (await refusalOfProtect({ paths: ["!a.md"], except: ["!CLAUDE.md"] })).split("\n");

    expect(paths).toContain("the rulebook lists `!a.md` in protect.paths.");
    expect(except).toBe(
      "the rulebook lists `!CLAUDE.md` in protect.except." +
        " The exclamation mark turns a pattern around, so it would open every other file to an agent." +
        " Name the files an agent may edit, without the mark.",
    );
  });

  it("leaves alone a mark that belongs to a group or to the name of a file", async () => {
    expect(await refusalOfProtect({ paths: ["!(README).md", "\\!note.md"], except: ["docs/!draft.md"] })).toBe("");
  });
});

describe("packages that share a folder name", () => {
  const app = { zones: [{ name: "app", patterns: ["**"] }] };
  const packages = {
    "packages/admin/api": app,
    "packages/admin/app": app,
    "packages/web/api": app,
    "packages/web/app": app,
  };
  const refusalNaming = async (memberNames: Record<string, string>): Promise<readonly string[]> =>
    (await refusalOf({ members: ["packages/*/*"], memberNames }, packages)).split("\n");

  it("are refused with the folders behind every shared name, and with the setting that tells them apart", async () => {
    const remedy = "Give a member another name under `memberNames` in the root configuration.";

    expect(await refusalNaming({})).toEqual([
      `api is claimed more than once, by the member packages/admin/api and the member packages/web/api. ${remedy}`,
      `app is claimed more than once, by the member packages/admin/app and the member packages/web/app. ${remedy}`,
    ]);
    expect(await refusalNaming({ "packages/web/api": "web-api", "packages/web/app": "site" })).toEqual([""]);
  });

  it("are refused for each name that belongs to no member, is empty or holds a slash", async () => {
    const names = { "web/app": "site", "packages/admin/api": "", "packages/admin/app": "admin/app" };

    expect(await refusalNaming(names)).toEqual([
      "`memberNames` gives a name to web/app, which is not a member." +
        " Write the folder from the root down, as in `packages/admin/app`.",
      '`memberNames` gives packages/admin/api the name "". A name has at least one character and no slash.',
      '`memberNames` gives packages/admin/app the name "admin/app". A name has at least one character and no slash.',
    ]);
  });
});

describe("a zone or text pattern that starts with an exclamation mark", () => {
  const web = { name: "web", patterns: ["src/web/**"] };

  it("is refused beside another pattern of its zone, which would then take in every other file", async () => {
    const core = { name: "core", patterns: ["src/core/**", "!src/core/old/**"] };

    expect(await refusalOf({ zones: [web, core] })).toBe(
      "the rulebook lists `!src/core/old/**` in the zone `core`." +
        " The exclamation mark turns a pattern around, so it would put every other file into this zone." +
        " To leave files out, name them in a zone above this one.",
    );
  });

  it("is refused beside another pattern in each list of texts, which would then read every other file", async () => {
    const text = { files: ["docs/**/*.md", "!docs/drafts/**"], strings: ["!src/old/**", "!src/new/**"] };
    const [files, strings] = (await refusalOf({ zones: [web], text })).split("\n");

    expect(files).toBe(
      "the rulebook lists `!docs/drafts/**` in text.files." +
        " The exclamation mark turns a pattern around, so it would read every other file." +
        " To leave a folder out, put the mark in front of a group, as in `docs/!(drafts)/**/*.md`.",
    );
    expect(strings).toContain("the rulebook lists `!src/old/**`, `!src/new/**` in text.strings.");
  });

  it("is accepted as the only one of its list, where it means what it says", async () => {
    const rest = { name: "rest", patterns: ["!src/web/**"] };

    expect(await refusalOf({ zones: [web, rest], text: { files: ["!docs/drafts/**"], strings: ["!src/old/**"] } })).toBe("");
  });
});

describe("a pattern with an exclamation mark in a list of exceptions or of files to read", () => {
  const zones = [{ name: "app", patterns: ["src/**"] }];
  const turned = "The exclamation mark turns a pattern around, so it would";

  it("is refused in every list of an isolate rule, where it would excuse what the rule keeps apart", async () => {
    const state = { shared: "!_state", allow: ["_ui", "!_api"] };
    const isolate = [
      { siblings: "src/jobs/*" },
      { siblings: "src/routes/*", except: ["_*", "!_private", state], wiring: ["**/index.ts", "!src/routes/util.ts"] },
    ];

    expect((await refusalOf({ zones, isolate })).split("\n")).toEqual([
      "the rulebook lists `!_private`, `!_state` in the except list of the isolate rule for `src/routes/*`." +
        ` ${turned} share every other sibling directory.` +
        " To leave one out, put the mark in front of round brackets, as in `_!(private)`.",
      "the rulebook lists `!_api` in the allow list of `!_state`, in the isolate rule for `src/routes/*`." +
        ` ${turned} allow every other shared directory.` +
        " To leave one out, put the mark in front of round brackets, as in `_!(private)`.",
      "the rulebook lists `!src/routes/util.ts` in the wiring list of the isolate rule for `src/routes/*`." +
        ` ${turned} let every other file sit beside the siblings.` +
        " To leave one out, put the mark in front of round brackets, as in `src/routes/!(util).ts`.",
    ]);
  });

  it("is refused in the rulebook of a package, which is named as the one to correct", async () => {
    const isolate = [{ siblings: "src/routes/*", except: ["_*", "!_private"], wiring: ["**/index.ts", "!old.ts"] }];
    const said = await refusalOf({ members: ["packages/*"] }, { "packages/lib": { zones, isolate } });
    const [except, wiring] = said.split("\n");

    expect(except).toContain(
      "packages/lib/trueup.config.ts lists `!_private` in the except list of the isolate rule for `src/routes/*`.",
    );
    expect(wiring).toContain("packages/lib/trueup.config.ts lists `!old.ts` in the wiring list");
  });

  it("is refused among the assets and in what the review budget leaves out", async () => {
    const reviewable = { additions: 9, deletions: 9, except: ["generated/**", "!generated/api/**"] };
    const [assets, except] = (await refusalOf({ zones, assets: ["**/*.css", "!old/**"], reviewable })).split("\n");

    expect(assets).toContain(`the rulebook lists \`!old/**\` in assets. ${turned} read every other file.`);
    expect(except).toBe(
      "the rulebook lists `!generated/api/**` in reviewable.except." +
        ` ${turned} leave every other file out of the count.` +
        " To count part of a folder, put the mark in front of round brackets, as in `generated/!(api)/**`.",
    );
  });

  it("is accepted as the only one of its list, where it means what it says", async () => {
    const except = [{ shared: "!_private", allow: ["!_api"] }];
    const isolate = [{ siblings: "src/routes/*", except, wiring: ["!src/routes/util.ts"] }];
    const reviewable = { additions: 9, deletions: 9, except: ["!src/**"] };

    expect(await refusalOf({ zones, isolate, assets: ["!old/**"], reviewable })).toBe("");
  });
});

describe("a member the root pattern found but cannot use", () => {
  it("names a directory that matched the pattern but holds no rulebook of its own", async () => {
    expect(await refusalFor("broken-members")).toContain(
      "packages/unruled matches a `members` pattern but holds no configuration file",
    );
  });

  it("names a member whose rulebook declares no zones, so nothing of it is governed", async () => {
    expect(await refusalFor("broken-members")).toContain(
      `${join(fixtureAt("broken-members"), "packages/zoneless/trueup.config.ts")} declares no zones`,
    );
  });

  it("reports both, rather than stopping at whichever member failed first", async () => {
    expect((await refusalFor("broken-members")).split("\n")).toHaveLength(2);
  });
});

describe("which rulebook a run answers to", () => {
  it("is the one above the folder it starts in", async () => {
    const project = fixtureAt("explained");

    expect(await spoken(join(project, "src/engine"))).toEqual(await spoken(project));
  });

  it("is the root's inside a package too, whose own rulebook holds only a part of the rules", async () => {
    const project = fixtureAt("federated");

    expect(await spoken(join(project, "packages/lib"))).toEqual(await spoken(project));
  });
});

describe("a project with no packages", () => {
  it("loads beside a folder nobody may open, since there is no package to look for", async () => {
    const project = mkdtempSync(join(tmpdir(), "trueup-locked-"));
    const locked = join(project, "locked");
    mkdirSync(join(project, "src"));
    writeFileSync(
      join(project, "trueup.config.ts"),
      'export default { include: ["src"], zones: [{ name: "app", patterns: ["src/**"] }] };\n',
    );
    mkdirSync(locked, { mode: 0o000 });

    try {
      expect((await loadConfig(join(project, "trueup.config.ts"))).memberConfigs).toEqual([]);
    } finally {
      chmodSync(locked, 0o700);
      discard(project);
    }
  });
});

describe("the roots a rulebook says to read", () => {
  it("reads an empty include list as the whole project, rather than as nothing at all", () => {
    expect(resolveInclude("/p", [])).toEqual(["/p"]);
  });

  it("keeps an absolute entry as it stands, and hangs a relative one off the project", () => {
    expect(resolveInclude("/p", ["/elsewhere", "src"])).toEqual(["/elsewhere", join("/p", "src")]);
  });

  it("refuses every entry that is no folder, a pattern and a file among them", async () => {
    const zones = [{ name: "app", patterns: ["**"] }];
    const include = ["packages", "src/**", "trueup.config.ts", tmpdir()];

    expect(await refusalOf({ include, zones }, { packages: {} })).toBe(
      "the rulebook lists `src/**`, `trueup.config.ts` in include, but no such folder exists." +
        " Write each folder from the root down and without a pattern, as in `packages/app`.",
    );
    expect(await refusalOf({ include: ["packages", tmpdir()], zones }, { packages: {} })).toBe("");
  });
});
