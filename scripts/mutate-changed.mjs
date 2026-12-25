import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const [folder, base = "origin/main"] = process.argv.slice(2);

if (folder === undefined) {
  process.stderr.write("name the package folder, such as packages/trueup, and the commit to compare with when it is not origin/main\n");
  process.exit(1);
}

const REPORT = join(folder, "node_modules/.stryker-reports/mutation.json");

const git = (...args) => execFileSync("git", ["-C", folder, ...args], { encoding: "utf8" });
const diff = (...args) => git("diff", "--relative", "--merge-base", base, ...args);
const sourcesNamedIn = (listing) => listing.split("\n").filter((file) => file.endsWith(".ts"));

const untracked = sourcesNamedIn(git("ls-files", "--others", "--exclude-standard", "--", "src"));

function linesChangedIn(file, code) {
  if (untracked.includes(file)) return new Set(code.keys().map((index) => index + 1));
  const hunks = diff("--unified=0", "--", file).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm);
  return new Set([...hunks].flatMap(([, start, count = "1"]) => Array.from({ length: Number(count) }, (_, step) => Number(start) + step)));
}

function readFreshReport(sources) {
  // a run that crashes writes no report, and the one before it would pass for the answer
  rmSync(REPORT, { force: true });
  spawnSync("pnpm", ["--dir", folder, "run", "mutate", "--force", "--reporters", "json", "--mutate", sources.join(",")], { stdio: "inherit" });
  return JSON.parse(readFileSync(REPORT, "utf8")).files;
}

function mutantsOnChangedLines(file, { source, mutants }) {
  const code = source.split("\n");
  const changed = linesChangedIn(file, code);
  return mutants
    .filter(({ status, location: { start, end } }) => status !== "Ignored" && [...changed].some((line) => line >= start.line && line <= end.line))
    .map(({ status, replacement, location: { start } }) => ({ status, place: `${join(folder, file)}:${start.line}`, code: code[start.line - 1].trim(), replacement }));
}

const files = [...sourcesNamedIn(diff("--name-only", "--diff-filter=d", "--", "src")), ...untracked];

if (files.length === 0) {
  process.stdout.write(`no source file in ${folder} differs from ${base}\n`);
  process.exit(0);
}

const report = readFreshReport(files);
const tried = files.filter((file) => file in report).flatMap((file) => mutantsOnChangedLines(file, report[file]));
// stryker counts a run that hits the time limit as caught, and under load a slow run hits it too
const unnoticed = tried.filter(({ status }) => status !== "Killed");

for (const { status, place, code, replacement } of unnoticed) {
  process.stdout.write(`\n${status} ${place}\n- ${code}\n+ ${(replacement ?? "").replace(/\s+/g, " ")}\n`);
}
process.stdout.write(`\n${unnoticed.length} of ${tried.length} mistakes on the changed lines made no test fail\n`);
