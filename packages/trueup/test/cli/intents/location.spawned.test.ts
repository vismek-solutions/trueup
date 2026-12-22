import { spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { INTENTS_PACKAGE } from "../../../src/cli/intents/location.ts";
import { nowhere } from "../../support/fixtures.ts";

const LOCATION = new URL("../../../src/cli/intents/location.ts", import.meta.url).href;
const INSTALLED = "/p/node_modules/@vismek-solutions/trueup/dist/cli/intents/run.js";

// pnpm starts vitest with a NODE_PATH that reaches this workspace's own packages from any directory
const foundFrom = (cwd: string): string => {
  const asked = `import { intentsModule } from ${JSON.stringify(LOCATION)};
    console.log(intentsModule(${JSON.stringify(INSTALLED)}, process.cwd()) ?? "nothing");`;
  const env = { ...process.env, NODE_PATH: "" };
  const ran = spawnSync(process.execPath, ["--input-type=module", "--eval", asked], { cwd, env, encoding: "utf8" });
  return `${ran.stdout}${ran.stderr}`.trim();
};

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
