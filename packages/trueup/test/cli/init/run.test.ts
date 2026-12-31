import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXIT_BAD_USAGE } from "../../../src/cli/command.ts";
import { CONFIG, configAt, initIn, memberIn, rootIn, staged } from "../../support/init.ts";
import { claimIn, reportForConfig } from "../../support/report.ts";

describe("what it says when it is done", () => {
  it("says exactly this for a single package, so a dropped line is a failure", () => {
    const directory = staged("init-solo");

    expect(initIn(directory).said).toBe(
      [
        "wrote trueup.yaml",
        "",
        "zones     spec · api · domain · app",
        "runners   biome · eslint, over test · src only",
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
        "wrote trueup.yaml",
        "wrote packages/big/trueup.yaml",
        "wrote packages/mid/trueup.yaml",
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
        "wrote trueup.yaml",
        "wrote apps/web/trueup.yaml",
        "wrote packages/empty/trueup.yaml",
        "wrote packages/lib/trueup.yaml",
        "kept  packages/ui/trueup.config.ts, already there",
        "",
        "members   packages/* · apps/*",
        "runners   fallow · oxlint, over packages · apps only",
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
        "wrote trueup.yaml",
        "",
        "zones     app",
        "runners   biome",
        "",
        "next      add `boundaries` to say which zones may reach which",
        "          turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean",
        "          run `trueup` to see what it finds",
      ].join("\n"),
    );
  });
});

describe("what it writes", () => {
  it("writes this root config for a single package, to the character", () => {
    const directory = staged("init-solo");
    initIn(directory);

    expect(configAt(directory, CONFIG)).toBe(
      [
        "format: 1",
        "zones:",
        "  - name: spec",
        "    patterns:",
        "      - test/**",
        "    role: tests",
        "  - name: api",
        "    patterns:",
        "      - src/api/**",
        "  - name: domain",
        "    patterns:",
        "      - src/domain/**",
        "  - name: app",
        "    patterns:",
        '      - "**"',
        "runners:",
        "  - use: biome",
        "    paths:",
        "      - test",
        "      - src",
        "  - use: eslint",
        "    patterns:",
        "      - test",
        "      - src",
        "",
      ].join("\n"),
    );
  });

  it("leaves a runner unscoped where no zone names a directory to scope it to", () => {
    const directory = staged("init-flat");
    initIn(directory);

    expect(rootIn(directory)).toEqual({ zones: [{ name: "app", patterns: ["**"] }], runners: [{ use: "biome" }] });
  });

  it("grants a package nothing for depending on itself, nor for an empty manifest", () => {
    const directory = staged("init-crowded");
    initIn(directory);

    for (const member of ["packages/big", "packages/mid"]) {
      expect(memberIn(directory, member)).not.toHaveProperty("allow");
    }
  });

  it("writes this root config for a workspace", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(rootIn(directory)).toEqual({
      members: ["packages/*", "apps/*"],
      runners: [{ use: "fallow" }, { use: "oxlint", paths: ["packages", "apps"] }],
    });
  });

  it("writes this member config, grant and all, with a zone for what the source folders missed", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(memberIn(directory, "apps/web")).toEqual({
      allow: ["lib", "ui"],
      zones: [
        { name: "pages", patterns: ["src/pages/**"] },
        { name: "evals", patterns: ["evals/**"] },
        { name: "app", patterns: ["**"] },
      ],
    });
  });

  it("writes the door first, so it wins first-match over the zones behind it", () => {
    const directory = staged("init-workspace");
    initIn(directory);

    expect(memberIn(directory, "packages/lib")).toEqual({
      zones: [
        { name: "api", patterns: ["src/index.ts", "src/vet/index.ts"], role: "api" },
        { name: "domain", patterns: ["src/domain/**"] },
        { name: "vet", patterns: ["src/vet/**"] },
      ],
    });
  });
});

describe("starting a single package", () => {
  it("writes a config whose zones hold every file and whose patterns each match one", async () => {
    const directory = staged("init-solo");
    initIn(directory);
    const report = await reportForConfig(join(directory, CONFIG));

    for (const claim of ["every-file-belongs-to-a-zone", "every-zone-pattern-matches-a-file"]) {
      expect(claimIn(report, claim)?.findings, claim).toEqual([]);
    }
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
