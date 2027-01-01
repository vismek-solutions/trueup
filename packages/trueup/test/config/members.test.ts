import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { runGuard } from "../../src/cli/guard/run.ts";
import { loadConfig, resolveInclude } from "../../src/config/load.ts";
import { memberDirectories } from "../../src/config/member-folders.ts";
import { check, type Overlay } from "../../src/main.ts";
import type { Report } from "../../src/report/model.ts";
import { fixtureAt, nowhere } from "../support/fixtures.ts";
import { claimIn, messagesIn, reportForConfig } from "../support/report.ts";

const ROOT = fixtureAt("federated");
const CONFIG = join(ROOT, "trueup.config.ts");
const BOUNDARY = "every-import-respects-its-zone-boundary";

const loaded = () => loadConfig(CONFIG);

const reportOf = async (overlay?: Overlay): Promise<Report> => {
  const { config, root, memberConfigs } = await loaded();
  const roots = resolveInclude(root, config.include);
  return await check({ root, roots, ignoreFiles: [CONFIG, ...memberConfigs], ...config, overlay });
};

const REACHES_ENGINE: Overlay = new Map([
  [
    join(ROOT, "packages/lib/src/domain/thing.ts"),
    'import { run } from "../engine/run.ts";\n\nexport const thing = run();\n',
  ],
]);

const breaches = async (): Promise<readonly string[]> => messagesIn(await reportOf(), BOUNDARY);

describe("a root that names members", () => {
  it("qualifies each member's zone with the member it came from", async () => {
    const { config } = await loaded();
    expect(config.zones.map((zone) => zone.name)).toEqual([
      "docs/pages",
      "lib/api",
      "lib/domain",
      "lib/engine",
      "ui/widgets",
    ]);
  });

  it("anchors a member's patterns at the member's own directory", async () => {
    const { config } = await loaded();
    const domain = config.zones.find((zone) => zone.name === "lib/domain");
    expect(domain?.patterns).toEqual(["packages/lib/src/domain/**"]);
  });

  it("needs no zones of its own", async () => {
    const { config } = await loaded();
    expect(config.zones.every((zone) => zone.name.includes("/"))).toBe(true);
  });

  it("reports every member's rulebook, so the guard can protect them all", async () => {
    const { memberConfigs } = await loaded();
    expect(memberConfigs.map((path) => path.slice(ROOT.length + 1))).toEqual([
      "apps/docs/trueup.config.ts",
      "packages/lib/trueup.config.ts",
      "packages/ui/trueup.config.ts",
    ]);
  });

  it("leaves the rulebooks themselves out of the analysis", async () => {
    expect(messagesIn(await reportOf(), "every-file-belongs-to-a-zone")).toEqual([]);
  });
});

describe("finding the directories a members pattern names", () => {
  const under = (patterns: readonly string[]): readonly string[] =>
    memberDirectories(ROOT, patterns).map((directory) => directory.slice(ROOT.length + 1));

  it("takes one directory per pattern match, from wherever in the tree they sit", () => {
    expect(under(["packages/*", "apps/*"])).toEqual(["apps/docs", "packages/lib", "packages/ui"]);
    expect(under(["**/lib"])).toEqual(["packages/lib"]);
  });

  it("looks no deeper than the patterns reach, so a directory inside a member is never one", () => {
    expect(under(["packages/**"])).toEqual(["packages", "packages/lib", "packages/ui"]);
    expect(under(["packages/**", "!packages/lib/src/domain"]), "an exclusion adds no depth").toEqual([
      "packages",
      "packages/lib",
      "packages/ui",
    ]);
  });

  it("leaves out what a pattern with an exclamation mark names, wherever it stands in the list", () => {
    expect(under(["packages/*", "!packages/ui"])).toEqual(["packages/lib"]);
    expect(under(["!packages/ui", "packages/*"])).toEqual(["packages/lib"]);
    expect(under(["packages/*/", "!packages/ui/"])).toEqual(["packages/lib"]);
    expect(under(["packages/*", "apps/*", "!**/ui/**", "!apps/*"])).toEqual(["packages/lib"]);
    expect(under(["!packages/ui"]), "nothing is named to leave it out of").toEqual([]);
  });

  it("reads an exclamation mark in front of a group as part of the pattern", () => {
    expect(under(["!(apps)/*"])).toEqual(["packages/lib", "packages/ui"]);
  });
});

describe("what one member may reach in another", () => {
  it("refuses a member nobody invited it into", async () => {
    expect(await breaches()).toContain(
      "is docs/pages and may not reach ui/widgets: widget from packages/ui/src/widget.ts",
    );
  });

  it("lets an invited member in through the api", async () => {
    expect((await breaches()).join(" ")).not.toContain("page.ts");
  });

  it("still refuses an invited member that reaches past the api", async () => {
    expect(await breaches()).toContain(
      "is docs/pages and may not reach lib/domain: thing from packages/lib/src/domain/thing.ts",
    );
  });

  it("lets the root forbid what a member granted itself", async () => {
    expect(await breaches()).toContain(
      "is lib/engine and may not reach ui/widgets: widget from packages/ui/src/widget.ts",
    );
  });
});

describe("a member that opens another one to some of its zones", () => {
  const openedBy = (allow: readonly unknown[]) =>
    nowhere(async (project) => {
      const write = (folder: string, settings: object): void => {
        mkdirSync(join(project, folder), { recursive: true });
        writeFileSync(join(project, folder, "trueup.config.ts"), `export default ${JSON.stringify(settings)};\n`);
        writeFileSync(
          join(project, folder, "package.json"),
          JSON.stringify({ name: `@acme/${folder}`, dependencies: { "@acme/other": "*" } }),
        );
      };
      const zone = (name: string): object => ({ name, patterns: [`src/${name}/**`] });
      write(".", { members: ["shop", "shared", "other"] });
      write("shop", { zones: [zone("pages"), zone("db")], allow });
      write("shared", { zones: [zone("wire")] });
      write("other", { zones: [zone("all")] });

      const { config } = await loadConfig(join(project, "trueup.config.ts"));
      const reach = config.boundaries.map((rule) => [rule.from, rule.allow.filter((to) => !to.startsWith("shop/"))]);
      return { reach: Object.fromEntries(reach), grants: config.grants.flatMap(({ grants }) => grants) };
    });

  it("keeps the other zones out, while a plain name still opens a member to all of them", async () => {
    const { reach, grants } = await openedBy(["other", { package: "shared", for: ["pages"] }]);

    expect(reach).toMatchObject({ "shop/pages": ["other/all", "shared/wire"], "shop/db": ["other/all"] });
    expect(grants.map(({ member }) => member), "both forms need a dependency").toEqual(["other", "shared"]);
  });

  it("is refused when it names no zone of its own, a key nothing reads, or the same member twice", async () => {
    await expect(openedBy([{ package: "shared", for: ["pages", "page"] }])).rejects.toThrow(
      "shop opens shared to page, but its own zones are pages and db",
    );
    await expect(openedBy([{ package: "shared", zones: ["pages"] }])).rejects.toThrow(
      "sets `zones` in allow[0], which a package opened to some zones does not read.",
    );
    await expect(openedBy(["shared", { package: "shared", for: ["pages"] }])).rejects.toThrow(
      "shop lists shared more than once in `allow`.",
    );
    await expect(openedBy([{ package: "typo", for: ["pages"] }])).rejects.toThrow("shop may reach typo, which is not a member");
  });
});

describe("a member that lies inside another one", () => {
  it("keeps its own files, which the outer member's widest zone and its rules never see", async () => {
    const report = await reportForConfig(join(fixtureAt("nested-members"), "trueup.config.ts"));

    expect(report.coverage.filesByZone).toEqual({ "red/app": 1, "lib/app": 1 });
    expect(messagesIn(report, "lib/names-the-files-it-sees")).toEqual(["packages/lib/src/main.ts"]);
  });

  it("is held to the directory limit of the root, never to the one of the outer member", async () => {
    const second = new Map(
      ["packages/lib/src/more.ts", "packages/lib/plugins/red/src/more.ts"].map((file) => [
        join(fixtureAt("nested-members"), file),
        "export const more = 3;\n",
      ]),
    );
    const report = await reportForConfig(join(fixtureAt("nested-members"), "trueup.config.ts"), second);

    expect(messagesIn(report, "no-directory-holds-too-many-files")).toEqual(["holds 2 files, more than the 1 allowed"]);
    const { config } = await loadConfig(join(fixtureAt("nested-members"), "limited.config.ts"));
    expect(config.directoryLimits.map(({ within, max }) => [basename(within), max])).toEqual([
      ["lib", 1],
      ["red", 8],
    ]);
  });

  it("gets no directory limit while no rulebook sets one, so the check stays off", async () => {
    const members = ["lib", "lib/red"];

    await nowhere(async (project) => {
      mkdirSync(join(project, "lib/red"), { recursive: true });
      writeFileSync(join(project, "trueup.config.ts"), `export default ${JSON.stringify({ members })};\n`);
      for (const member of members) {
        writeFileSync(
          join(project, member, "trueup.config.ts"),
          'export default { zones: [{ name: "app", patterns: ["**"] }] };\n',
        );
      }

      expect((await loadConfig(join(project, "trueup.config.ts"))).config.directoryLimits).toEqual([]);
    });
  });
});

describe("two members with the same folder name", () => {
  it("are told apart once the root names one of them, in every zone and in what each may reach", async () => {
    const report = await reportForConfig(join(fixtureAt("same-names"), "trueup.config.ts"));

    expect(Object.keys(report.coverage.filesByZone)).toEqual([
      "admin-app/pages",
      "admin-app/domain",
      "app/pages",
      "app/domain",
    ]);
    expect(messagesIn(report, BOUNDARY)).toEqual([
      "is admin-app/pages and may not reach app/domain: cart from packages/web/app/domain/cart.ts",
    ]);
  });
});

describe("why a member refused an import", () => {
  const guidance = async (overlay?: Overlay): Promise<string> =>
    claimIn(await reportOf(overlay), BOUNDARY)?.guidance ?? "";

  it("names the door standing in front of the zone the import reached", async () => {
    expect(await guidance()).toContain(
      "lib has an api zone, so every other package reaches it through lib/api and nowhere else. That closes lib/domain.",
    );
  });

  it("stays quiet about a member with no door, where the refusal was the missing invitation", async () => {
    expect(await guidance()).not.toContain("ui has an api zone");
  });

  it("stays quiet when the refusal stayed inside one member, whose own zones are open to it", async () => {
    expect(await guidance(REACHES_ENGINE)).not.toContain("lib/engine");
  });
});

describe("naming a member that is not there", () => {
  const rulebookIn = (fixture: string): string => join(fixtureAt(fixture), "trueup.config.ts");

  it("refuses a name no member declares, rather than reaching nothing in silence", async () => {
    await expect(loadConfig(rulebookIn("unknown-member"))).rejects.toThrow(
      "packages/lib may reach typo, which is not a member",
    );
  });

  it("refuses a member that lists itself", async () => {
    await expect(loadConfig(rulebookIn("self-allowing-member"))).rejects.toThrow(
      "packages/lib lists itself in `allow`",
    );
  });
});

describe("what a member says about itself", () => {
  it("qualifies its own boundary on both sides", async () => {
    const { config } = await loaded();
    expect(config.boundaries?.[0]).toMatchObject({ from: "lib/domain", allow: ["lib/api"] });
  });

  it("judges only its own member's zones, so it cannot revoke a door another member opened", async () => {
    const { config } = await loaded();
    const internal = config.boundaries?.find((rule) => rule.from === "lib/domain");

    expect(internal?.governs).toEqual(["lib/api", "lib/domain", "lib/engine"]);
  });

  it("is enforced like any other boundary", async () => {
    const report = await reportOf(REACHES_ENGINE);

    expect(messagesIn(report, BOUNDARY)).toContain(
      "is lib/domain and may not reach lib/engine: run from packages/lib/src/engine/run.ts",
    );
  });
});

describe("a root rule that names a member", () => {
  const boundariesOf = async (fixture: string) => {
    const { config } = await loadConfig(join(fixtureAt(fixture), "trueup.config.ts"));
    return config.boundaries ?? [];
  };

  const crossing = async () =>
    (await boundariesOf("member-boundary")).find(
      (rule) => rule.from === "web/pages" && rule.allow.includes("lib/api"),
    );

  it("anchors on the imported module, because a door is a re-exporter the declaring file walks past", async () => {
    expect((await crossing())?.anchor).toBe("imported-module");
  });

  it("opens the member's api and not the zones behind it", async () => {
    expect((await crossing())?.allow).toEqual(["web/pages", "lib/api"]);
  });

  it("leaves a rule between plain zones anchored on the declaring file", async () => {
    const plain = (await boundariesOf("member-boundary")).find((rule) => rule.from === "guide");

    expect(plain?.anchor).toBeUndefined();
  });

  it("refuses declaring-file anchoring on a member rule instead of never matching", async () => {
    const path = join(fixtureAt("anchored-member-boundary"), "trueup.config.ts");

    await expect(loadConfig(path)).rejects.toThrow(/no api zone can ever satisfy/);
  });
});

describe("protecting the rulebooks", () => {
  const proposeTo = async (path: string): Promise<string> => {
    let output = "";
    await runGuard({
      cwd: ROOT,
      stdin: JSON.stringify({
        tool_name: "Write",
        permission_mode: "acceptEdits",
        tool_input: { file_path: join(ROOT, path), content: "export default {}" },
      }),
      write: (line) => (output += line),
    });
    return output;
  };

  it("refuses an edit to a member's own rulebook, not only the root's", async () => {
    expect(await proposeTo("packages/lib/trueup.config.ts")).toContain(
      "no-edit-changes-the-rules-themselves",
    );
  });

  it("still refuses the root rulebook", async () => {
    expect(await proposeTo("trueup.config.ts")).toContain("no-edit-changes-the-rules-themselves");
  });
});
