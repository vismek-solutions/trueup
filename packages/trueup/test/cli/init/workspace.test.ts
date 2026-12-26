import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONFIG, configAt, initIn, staged } from "../../support/init.ts";

const addPackage = (root: string, path: string, manifest: object): void => {
  mkdirSync(join(root, path, "src"), { recursive: true });
  writeFileSync(join(root, path, "package.json"), JSON.stringify(manifest), "utf8");
  writeFileSync(join(root, path, "src/main.ts"), "export const main = 1;\n", "utf8");
};

describe("starting a workspace", () => {
  it("names the workspace globs as members instead of zoning the root", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);
    const written = configAt(directory, CONFIG);

    expect(written).toContain('members: ["packages/*", "apps/*"],');
    expect(written).not.toContain("zones:");
    expect(written).not.toContain("memberNames");
    expect(said).not.toContain("renamed");
  });

  it("gives every package a rulebook of its own", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "packages", "lib", CONFIG)).toContain(
      '{ name: "domain", patterns: ["src/domain/**"] }',
    );
    expect(existsSync(join(directory, "apps", "web", CONFIG))).toBe(true);
  });

  it("leaves a package that already had one untouched", () => {
    const directory = staged("init-workspace");
    const { said } = initIn(directory);

    expect(said).toContain("kept  packages/ui/trueup.config.ts");
    expect(configAt(directory, "packages", "ui", CONFIG)).toContain('{ name: "kept"');
  });

  it("still gives a package with no source a zone, or loading the config throws", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "packages", "empty", CONFIG)).toContain('{ name: "app", patterns: ["**"] },');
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

  it("seeds `allow` from the workspace dependencies a package declares, sorted, and leaves it out where there are none", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "apps", "web", CONFIG)).toContain('allow: ["lib", "ui"],');
    expect(configAt(directory, "packages", "lib", CONFIG)).not.toContain("allow:");
  });

  it("makes the exported barrel a door, so a grant does not open the whole package", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "packages", "lib", CONFIG)).toContain(
      '{ name: "api", patterns: ["src/index.ts", "src/vet/index.ts"], role: "api" }',
    );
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
    expect(configAt(directory, CONFIG)).toContain('members: ["packages/*", "apps/*", "!packages/lib"],');
    expect(configAt(directory, "apps", "web", CONFIG)).toContain('allow: ["ui"],');
    expect(said).toContain("no zone   e2e · packages/lib · vitest.config.ts\n");
    expect(said).toContain("over packages · apps only");
  });

  it("writes a rulebook into each package a glob reaches at any depth, and into no folder between them", () => {
    const directory = staged("init-workspace");
    writeFileSync(join(directory, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*"\n  - "apps/**"\n', "utf8");
    const { said } = initIn(directory);

    expect(existsSync(join(directory, "apps", "web", CONFIG))).toBe(true);
    expect(existsSync(join(directory, "apps", CONFIG))).toBe(false);
    expect(configAt(directory, CONFIG)).toContain('members: ["packages/*", "apps/web"],');
    expect(said).toContain("members   packages/* · apps/web\n");
  });

  it("writes no zone for the files of a package that lies inside another one into the outer rulebook", () => {
    const directory = staged("init-workspace");
    addPackage(directory, "packages/lib/plugins/red", {});
    writeFileSync(join(directory, "pnpm-workspace.yaml"), 'packages:\n  - "packages/**"\n  - "apps/*"\n', "utf8");
    initIn(directory);

    expect(configAt(directory, "packages/lib", CONFIG)).not.toContain("plugins");
    expect(configAt(directory, "packages/lib/plugins/red", CONFIG)).toContain('{ name: "app", patterns: ["**"] }');
  });

  it("gives packages with one folder name a name each, and grants what they depend on by it", () => {
    const directory = staged("init-workspace");
    addPackage(directory, "packages/admin/app", { name: "admin" });
    addPackage(directory, "packages/web/app", { name: "web", dependencies: { admin: "workspace:*" } });
    addPackage(directory, "apps/desk", { dependencies: { admin: "workspace:*", web: "workspace:*" } });
    writeFileSync(join(directory, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*/app"\n  - "apps/*"\n', "utf8");
    const { said } = initIn(directory);

    expect(configAt(directory, CONFIG)).toContain(
      [
        '  members: ["packages/*/app", "apps/*"],',
        "  memberNames: {",
        '    "packages/admin/app": "admin-app",',
        '    "packages/web/app": "web-app",',
        "  },",
        "  runners: [",
      ].join("\n"),
    );
    expect(configAt(directory, "packages/web/app", CONFIG)).toContain('allow: ["admin-app"],');
    expect(configAt(directory, "apps/desk", CONFIG)).toContain('allow: ["admin-app", "web-app"],');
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
