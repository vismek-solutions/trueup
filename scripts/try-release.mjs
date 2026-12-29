import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { trialsIn } from "./support/trial.mjs";

const root = mkdtempSync(join(tmpdir(), "trueup-release-"));
const project = join(root, "project");

const FILES = {
  "package.json": '{ "name": "fresh", "private": true, "type": "module" }\n',
  ".gitignore": "node_modules\n.trueup-cache\n.trueup-intents.json\n",
  "src/cart.ts": "export const cart = 1;\n",
  "test/cart.test.ts": `import { expect, test } from "vitest";
import { cart } from "../src/cart.ts";

test("[cart/counted] holds one item", () => {
  expect(cart).toBe(1);
});
`,
  "vitest.config.ts": `import IntentsReporter from "@vismek-solutions/trueup-intents/reporter";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    reporters: ["default", new IntentsReporter({ outputFile: ".trueup-intents.json" })],
  },
});
`,
  ".intents/cart.yaml": `intent: cart
goal: A shopper sees what they buy.
covers:
  - "src/**"
claims:
  - id: counted
    says: The cart shows how many items it holds.
    check: test
`,
};

function run(command, args, { cwd = project, quiet = false } = {}) {
  process.stdout.write(`\n$ ${command} ${args.join(" ")}\n`);
  const { status, stdout, stderr } = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (status !== 0 || !quiet) process.stdout.write(stdout + stderr);
  if (status === 0) return;
  process.stderr.write(`\nthis step failed, and the project is in ${project}\n`);
  process.exit(1);
}

function packBoth() {
  run("pnpm", ["--filter", "./packages/*", "pack", "--pack-destination", root], { cwd: ".", quiet: true });
  return readdirSync(root)
    .filter((file) => file.endsWith(".tgz"))
    .map((file) => join(root, file));
}

function nameBothOnNpm() {
  const manifests = ["trueup", "intents"].map((folder) => readFileSync(`packages/${folder}/package.json`, "utf8"));
  return manifests.map((manifest) => JSON.parse(manifest)).map(({ name, version }) => `${name}@${version}`);
}

const SOURCES = { packed: packBoth, npm: nameBothOnNpm };
const [source, linesFile] = process.argv.slice(2);

if (!Object.hasOwn(SOURCES, source ?? "")) {
  process.stderr.write("say where the packages come from: packed for this checkout, npm for the published version\n");
  process.exit(1);
}

const lines = linesFile === undefined ? undefined : await import(pathToFileURL(resolve(linesFile)).href);

for (const [path, text] of Object.entries(FILES)) {
  mkdirSync(dirname(join(project, path)), { recursive: true });
  writeFileSync(join(project, path), text);
}

run("git", ["init", "--quiet"]);
// npm keeps its last answer for some minutes, so a version approved just now would look missing
run("npm", ["install", "--prefer-online", "--no-audit", "--no-fund", "--save-dev", "vitest", ...SOURCES[source]()]);
run("npm", ["ls", "--depth=0"]);
run("npx", ["trueup", "init"]);
run("npx", ["trueup", "--dots"]);
run("npx", ["vitest", "run"]);
run("npx", ["trueup", "intents", "check", "--results=.trueup-intents.json"]);

process.stdout.write(`\nboth packages work, and the project stays in ${project}\n`);
await lines?.default(trialsIn(project));
