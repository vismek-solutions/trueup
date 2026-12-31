import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../../src/config/load.ts";
import { CONFIG, configAt, initIn, memberIn, rootIn, staged } from "../../support/init.ts";

const addPackage = (root: string, path: string, manifest: object): void => {
  mkdirSync(join(root, path, "src"), { recursive: true });
  writeFileSync(join(root, path, "package.json"), JSON.stringify(manifest), "utf8");
  writeFileSync(join(root, path, "src/main.ts"), "export const main = 1;\n", "utf8");
};

describe("starting a workspace", () => {
  it("names the workspace globs as members instead of zoning the root", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);
    const written = rootIn(directory);

    expect(written.members).toEqual(["packages/*", "apps/*"]);
    expect(written).not.toHaveProperty("zones");
    expect(written).not.toHaveProperty("memberNames");
    expect(said).not.toContain("renamed");
  });

  it("leaves a package that already had a rulebook untouched, and loads together with it", async () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);

    expect(said).toContain("kept  packages/ui/trueup.config.ts");
    expect(configAt(directory, "packages/ui/trueup.config.ts")).toContain('{ name: "kept"');
    expect(existsSync(join(directory, "packages/ui", CONFIG))).toBe(false);

    const { config } = await loadConfig(join(directory, CONFIG));
    expect(config.zones.map(({ name }) => name)).toEqual(expect.arrayContaining(["ui/kept", "lib/domain", "web/pages"]));
  });

  it("still gives a package with no source a zone, or loading the config throws", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(memberIn(directory, "packages/empty").zones).toEqual([{ name: "app", patterns: ["**"] }]);
  });

  it("calls a package crowded past ten zones, not at ten", () => {
    const { said } = initIn(staged("init-crowded"));

    expect(said).toContain("crowded   big");
    expect(said).not.toContain("crowded   mid");
  });

  it("says which packages hold no source yet, because their zones match nothing", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);

    expect(said).toContain("no source packages/empty");
  });

  it("names the top-level directories no member claims", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);

    expect(said).toContain("no zone   e2e");
  });

  it("writes no rulebook into a package the workspace file leaves out, and names it as code in no zone", () => {
    const directory = staged("init-workspace");
    writeFileSync(
      join(directory, "pnpm-workspace.yaml"),
      'packages:\n  - "packages/*"\n  - "apps/*"\n  - "!packages/lib"\n',
      "utf8",
    );
    const { said } = initIn(directory);

    expect(existsSync(join(directory, "packages", "lib", CONFIG))).toBe(false);
    expect(existsSync(join(directory, "packages", CONFIG))).toBe(false);
    expect(rootIn(directory).members).toEqual(["packages/*", "apps/*", "!packages/lib"]);
    expect(memberIn(directory, "apps/web").allow).toEqual(["ui"]);
    expect(said).toContain("no zone   e2e · packages/lib · vitest.config.ts\n");
    expect(said).toContain("over packages · apps only");
  });

  it("writes a rulebook into each package a glob reaches at any depth, and into no folder between them", () => {
    const directory = staged("init-workspace");
    writeFileSync(join(directory, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*"\n  - "apps/**"\n', "utf8");
    const { said } = initIn(directory);

    expect(existsSync(join(directory, "apps", "web", CONFIG))).toBe(true);
    expect(existsSync(join(directory, "apps", CONFIG))).toBe(false);
    expect(rootIn(directory).members).toEqual(["packages/*", "apps/web"]);
    expect(said).toContain("members   packages/* · apps/web\n");
  });

  it("writes no zone for the files of a package that lies inside another one into the outer rulebook", () => {
    const directory = staged("init-workspace");
    addPackage(directory, "packages/lib/plugins/red", {});
    writeFileSync(join(directory, "pnpm-workspace.yaml"), 'packages:\n  - "packages/**"\n  - "apps/*"\n', "utf8");
    initIn(directory);

    expect(configAt(directory, "packages/lib", CONFIG)).not.toContain("plugins");
    expect(memberIn(directory, "packages/lib/plugins/red").zones).toEqual([{ name: "app", patterns: ["**"] }]);
  });

  it("gives packages with one folder name a name each, and grants what they depend on by it", () => {
    const directory = staged("init-workspace");
    addPackage(directory, "packages/admin/app", { name: "admin" });
    addPackage(directory, "packages/web/app", { name: "web", dependencies: { admin: "workspace:*" } });
    addPackage(directory, "apps/desk", { dependencies: { admin: "workspace:*", web: "workspace:*" } });
    writeFileSync(join(directory, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*/app"\n  - "apps/*"\n', "utf8");
    const { said } = initIn(directory);

    expect(rootIn(directory)).toMatchObject({
      members: ["packages/*/app", "apps/*"],
      memberNames: { "packages/admin/app": "admin-app", "packages/web/app": "web-app" },
    });
    expect(memberIn(directory, "packages/web/app").allow).toEqual(["admin-app"]);
    expect(memberIn(directory, "apps/desk").allow).toEqual(["admin-app", "web-app"]);
    expect(said).toContain(
      [
        "",
        "",
        "renamed   packages/admin/app as admin-app · packages/web/app as web-app",
        "          each shares its folder name with another package, so `memberNames` in the",
        "          root config tells them apart",
        "",
      ].join("\n"),
    );
  });

  it("does not list the rulebooks it just wrote as uncovered source", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);

    expect(said.split("\n").find((line) => line.startsWith("no zone"))).not.toContain(CONFIG);
  });

  it("says the runners only cover what the zones cover", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);

    expect(said).toContain("over packages · apps only");
  });
});
