import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INTENTS_PACKAGE } from "../../../src/cli/intents/location.ts";
import { nowhere } from "../../support/fixtures.ts";
import { wrote } from "../../support/repository.ts";

const CLI = new URL("../../../src/cli/", import.meta.url);
const LOCATION = new URL("intents/location.ts", CLI).href;
const INSTALLED = "/p/node_modules/@vismek-solutions/trueup/dist/cli/intents/run.js";

// pnpm starts vitest with a NODE_PATH that reaches this workspace's own packages from any directory
const nodeRan = (cwd: string, script: string) => {
  const env = { ...process.env, NODE_PATH: "" };
  return spawnSync(process.execPath, ["--input-type=module", "--eval", script], { cwd, env, encoding: "utf8" });
};

const foundFrom = (cwd: string): string => {
  const ran = nodeRan(
    cwd,
    `import { intentsModule } from ${JSON.stringify(LOCATION)};
    console.log(intentsModule(${JSON.stringify(INSTALLED)}, process.cwd()) ?? "nothing");`,
  );
  return `${ran.stdout}${ran.stderr}`.trim();
};

const answerOf = (versions: { readonly trueup: string; readonly intents: string }) =>
  nowhere((cwd) => {
    for (const [folder, version] of Object.entries(versions)) {
      wrote(cwd, `packages/${folder}/package.json`, JSON.stringify({ type: "module", version }));
    }
    wrote(cwd, "packages/intents/src/index.ts", 'export const runIntents = ({ write }) => (write("{}"), 1);\n');
    const copied = join(cwd, "packages/trueup/src/cli");
    cpSync(fileURLToPath(CLI), copied, { recursive: true });

    const { status, stdout, stderr } = nodeRan(
      cwd,
      `import { runIntentsCommand } from ${JSON.stringify(join(copied, "intents/run.ts"))};
      process.exitCode = await runIntentsCommand({ cwd: process.cwd(), argv: [], write: (line) => console.log(line) });`,
    );
    return Promise.resolve({ status, stdout, stderr });
  });

describe("finding the intents package once trueup is installed", () => {
  it("reads the copy the project installed, and finds none where there is none", async () => {
    await nowhere((cwd) => {
      expect(foundFrom(cwd)).toBe("nothing");

      const installed = join(cwd, "node_modules", INTENTS_PACKAGE);
      mkdirSync(installed, { recursive: true });
      writeFileSync(join(installed, "package.json"), JSON.stringify({ exports: "./index.js" }));
      writeFileSync(join(installed, "index.js"), "");

      expect(foundFrom(cwd)).toBe(join(realpathSync(installed), "index.js"));
      return Promise.resolve();
    });
  });
});

describe("running an intents package of another version", () => {
  it("names both versions beside the answer, which stays whole for a script that reads it", async () => {
    expect(await answerOf({ trueup: "2.1.0", intents: "2.0.3" })).toEqual({
      status: 1,
      stdout: "{}\n",
      stderr:
        "notice    trueup 2.1.0 runs trueup-intents 2.0.3 here, so this answer may not fit the guides and the changelog. Install the same version of both packages.\n",
    });
    expect(await answerOf({ trueup: "2.1.0", intents: "2.1.0" })).toEqual({ status: 1, stdout: "{}\n", stderr: "" });
  });
});
