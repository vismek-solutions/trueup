import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const PUBLISHED = "https://vismek-solutions.github.io/trueup/";
const FILES = ["trueup", "intents"].flatMap((name) => [`mutation-${name}/index.html`, `mutation-${name}/score.json`]);

// a pull request of a stranger can run a workflow of this name, and only main runs one on a schedule
const NIGHTLY = ["--workflow", "mutation.yml", "--event", "schedule", "--status", "success"];

const [site] = process.argv.slice(2);

if (site === undefined) {
  process.stderr.write("name the folder that holds the built site\n");
  process.exit(1);
}

function downloadLastNight() {
  const [run] = JSON.parse(execFileSync("gh", ["run", "list", ...NIGHTLY, "--limit", "1", "--json", "databaseId"], { encoding: "utf8" }));
  if (run === undefined) return false;

  const args = ["run", "download", String(run.databaseId), "--pattern", "mutation-*", "--dir", site];
  if (spawnSync("gh", args, { stdio: "inherit" }).status !== 0) return false;

  process.stdout.write(`took the mutation reports of run ${run.databaseId}\n`);
  return true;
}

async function copyPublished(file) {
  const answer = await fetch(new URL(file, PUBLISHED));
  if (!answer.ok) {
    process.stdout.write(`::warning::no mutation report to publish, ${answer.url} answered ${answer.status}\n`);
    return;
  }
  mkdirSync(dirname(join(site, file)), { recursive: true });
  writeFileSync(join(site, file), Buffer.from(await answer.arrayBuffer()));
}

if (!downloadLastNight()) {
  // GitHub deletes the files of a run after a while, and the published copy stays
  await Promise.all(FILES.map(copyPublished));
}
