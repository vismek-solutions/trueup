import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXIT_BAD_USAGE } from "../../../src/cli/command.ts";
import { CONFIG, configAt, initIn, staged } from "../../support/init.ts";

describe("what it says when it is done", () => {
  it("says exactly this for a single package, so a dropped line is a failure", () => {
    const directory = staged("init-solo");

    expect(initIn(directory).said).toBe(
      [
        "wrote trueup.config.ts",
        "",
        "zones     spec · api · domain · app",
        "runners   biomeRunner · eslintRunner, over test · src only",
        "",
        "next      add `boundaries` to say which zones may reach which",
        "          turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean",
        "          run `trueup` to see what it finds",
      ].join("\n"),
    );
  });

  it("says exactly this where a package has a zone per folder and no linter is installed", () => {
    const directory = staged("init-crowded");

    expect(initIn(directory).said).toBe(
      [
        "wrote trueup.config.ts",
        "wrote packages/big/trueup.config.ts",
        "wrote packages/mid/trueup.config.ts",
        "",
        "members   packages/*",
        "runners   none, no linter in package.json",
        "",
        "crowded   big got 11 zones, one per folder",
        "          consider merging any two you would never write a rule between",
        "",
        "next      add `boundaries` to say which zones may reach which",
        "          turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean",
        "          run `trueup` to see what it finds",
      ].join("\n"),
    );
  });

  it("says exactly this for a workspace, caveats and all", () => {
    const directory = staged("init-workspace");

    expect(initIn(directory).said).toBe(
      [
        "wrote trueup.config.ts",
        "wrote apps/web/trueup.config.ts",
        "wrote packages/empty/trueup.config.ts",
        "wrote packages/lib/trueup.config.ts",
        "kept  packages/ui/trueup.config.ts, already there",
        "",
        "members   packages/* · apps/*",
        "runners   fallowRunner · oxlintRunner, over packages · apps only",
        "",
        "no zone   e2e · vitest.config.ts",
        "          source no member claims; give it zones in the root config, or it fails as",
        "          unclassified and your linters never see it",
        "",
        "no source packages/empty",
        "          their zones match nothing until those hold code, or narrow `members`",
        "",
        "next      add `boundaries` to say which zones may reach which",
        "          turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean",
        "          run `trueup` to see what it finds",
      ].join("\n"),
    );
  });

  it("says exactly this where every file sits at the root, so no zone names a directory", () => {
    const directory = staged("init-flat");

    expect(initIn(directory).said).toBe(
      [
        "wrote trueup.config.ts",
        "",
        "zones     app",
        "runners   biomeRunner",
        "",
        "next      add `boundaries` to say which zones may reach which",
        "          turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean",
        "          run `trueup` to see what it finds",
      ].join("\n"),
    );
  });
});

describe("what it writes, to the character", () => {
  it("writes this root config for a single package", () => {
    const directory = staged("init-solo");
    initIn(directory);

    expect(configAt(directory, CONFIG)).toBe(
      [
        'import { defineConfig, biomeRunner, eslintRunner } from "@vismek-solutions/trueup";',
        "",
        "export default defineConfig({",
        "  zones: [",
        '    { name: "spec", patterns: ["test/**"], role: "tests" },',
        '    { name: "api", patterns: ["src/api/**"] },',
        '    { name: "domain", patterns: ["src/domain/**"] },',
        '    { name: "app", patterns: ["**"] },',
        "  ],",
        "  runners: [",
        '    biomeRunner({ paths: ["test", "src"] }),',
        '    eslintRunner({ patterns: ["test", "src"] }),',
        "  ],",
        "});",
        "",
      ].join("\n"),
    );
  });

  it("leaves a runner unscoped where no zone names a directory to scope it to", () => {
    const directory = staged("init-flat");
    initIn(directory);

    expect(configAt(directory, CONFIG)).toBe(
      [
        'import { defineConfig, biomeRunner } from "@vismek-solutions/trueup";',
        "",
        "export default defineConfig({",
        "  zones: [",
        '    { name: "app", patterns: ["**"] },',
        "  ],",
        "  runners: [",
        "    biomeRunner(),",
        "  ],",
        "});",
        "",
      ].join("\n"),
    );
  });

  it("grants a package nothing for depending on itself", () => {
    const directory = staged("init-crowded");
    initIn(directory);

    expect(configAt(directory, "packages", "big", CONFIG)).not.toContain("allow:");
  });

  it("grants a package with an empty manifest nothing, rather than reading through it", () => {
    const directory = staged("init-crowded");
    initIn(directory);

    expect(configAt(directory, "packages", "mid", CONFIG)).not.toContain("allow:");
  });

  it("writes this root config for a workspace", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, CONFIG)).toBe(
      [
        'import { defineConfig, fallowRunner, oxlintRunner } from "@vismek-solutions/trueup";',
        "",
        "export default defineConfig({",
        '  members: ["packages/*", "apps/*"],',
        "  runners: [",
        "    fallowRunner(),",
        '    oxlintRunner({ paths: ["packages", "apps"] }),',
        "  ],",
        "});",
        "",
      ].join("\n"),
    );
  });

  it("writes this member config, grant and all", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "apps", "web", CONFIG)).toBe(
      [
        'import { defineMember } from "@vismek-solutions/trueup";',
        "",
        "export default defineMember({",
        '  allow: ["lib", "ui"],',
        "  zones: [",
        '    { name: "pages", patterns: ["src/pages/**"] },',
        '    { name: "evals", patterns: ["evals/**"] },',
        '    { name: "app", patterns: ["**"] },',
        "  ],",
        "});",
        "",
      ].join("\n"),
    );
  });

  it("writes the door first, so it wins first-match over the zones behind it", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "packages", "lib", CONFIG)).toBe(
      [
        'import { defineMember } from "@vismek-solutions/trueup";',
        "",
        "export default defineMember({",
        "  zones: [",
        '    { name: "api", patterns: ["src/index.ts", "src/vet/index.ts"], role: "api" },',
        '    { name: "domain", patterns: ["src/domain/**"] },',
        '    { name: "vet", patterns: ["src/vet/**"] },',
        "  ],",
        "});",
        "",
      ].join("\n"),
    );
  });
});

describe("starting a single package", () => {
  it("wires no linter the package.json does not already have", () => {
    const directory = staged("init-solo");
    initIn(directory);

    expect(configAt(directory, CONFIG)).not.toContain("oxlintRunner");
  });

  it("writes no pattern that matches nothing, which its own claims would reject", () => {
    const directory = staged("init-solo");
    initIn(directory);

    expect(configAt(directory, CONFIG)).not.toContain("*.spec.*");
  });

  it("sweeps whatever the source folders missed, rather than only src", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(configAt(directory, "apps", "web", CONFIG)).toContain('{ name: "evals", patterns: ["evals/**"] }');
    expect(configAt(directory, "apps", "web", CONFIG)).toContain('{ name: "app", patterns: ["**"] }');
  });

  it("refuses to overwrite a config that is already there", () => {
    const directory = staged("init-solo");
    initIn(directory);
    const first = configAt(directory, CONFIG);

    const again = initIn(directory);

    expect(again.code).toBe(EXIT_BAD_USAGE);
    expect(again.said).toContain("already exists");
    expect(configAt(directory, CONFIG)).toBe(first);
  });
});

describe("refusing arguments it does not know", () => {
  it("takes none", () => {
    const directory = staged("init-solo");
    const { code, said } = initIn(directory, ["--members", "packages/*"]);

    expect(code).toBe(EXIT_BAD_USAGE);
    expect(said).toBe("unrecognised: --members packages/*\nusage: trueup init");
    expect(existsSync(join(directory, CONFIG))).toBe(false);
  });
});
