import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { trialsIn } from "./support/trial.mjs";

const root = mkdtempSync(join(tmpdir(), "trueup-release-"));
const project = join(root, "project");

const DEMO = "examples/all";
const RULEBOOK = "trueup.yaml";
const WRITTEN_BY_INIT = "trueup.config.ts";
const NOT_COPIED = new Set([RULEBOOK, "node_modules", "package-lock.json"]);

function run(command, args, { cwd = project, quiet = false } = {}) {
  process.stdout.write(`\n$ ${command} ${args.join(" ")}\n`);
  const { status, stdout, stderr } = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (status !== 0 || !quiet) process.stdout.write(stdout + stderr);
  if (status === 0) return;
  process.stderr.write(`\nthis step failed, and the project is in ${project}\n`);
  process.exit(1);
}

function packEvery() {
  run("pnpm", ["--filter", "./packages/*", "pack", "--pack-destination", root], { cwd: ".", quiet: true });
  return readdirSync(root)
    .filter((file) => file.endsWith(".tgz"))
    .map((file) => join(root, file));
}

function nameBothOnNpm() {
  const manifests = ["trueup", "intents"].map((folder) => readFileSync(`packages/${folder}/package.json`, "utf8"));
  return manifests.map((manifest) => JSON.parse(manifest)).map(({ name, version }) => `${name}@${version}`);
}

const SOURCES = { packed: packEvery, npm: nameBothOnNpm };
const [source, linesFile] = process.argv.slice(2);

if (!Object.hasOwn(SOURCES, source ?? "")) {
  process.stderr.write("say where the packages come from: packed for this checkout, npm for the published version\n");
  process.exit(1);
}

const lines = linesFile === undefined ? undefined : await import(pathToFileURL(resolve(linesFile)).href);

cpSync(DEMO, project, { recursive: true, filter: (path) => !NOT_COPIED.has(basename(path)) });

run("git", ["init", "--quiet"]);
// npm keeps its last answer for some minutes, so a version approved just now would look missing
run("npm", ["install", "--prefer-online", "--no-audit", "--no-fund", "--save-dev", "vitest", ...SOURCES[source]()]);
run("npm", ["ls", "--depth=0"]);
run("npx", ["trueup", "init"]);
run("npx", ["trueup", "--dots"]);
rmSync(join(project, WRITTEN_BY_INIT));
cpSync(join(DEMO, RULEBOOK), join(project, RULEBOOK));
run("npx", ["trueup", "--dots"]);
run("npx", ["vitest", "run"]);
run("npx", ["trueup", "intents", "check", "--results=.trueup-intents.json"]);

process.stdout.write(`\nthe packages work, and the project stays in ${project}\n`);
await lines?.default(trialsIn(project));
