import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const PUBLISHED = "https://vismek-solutions.github.io/trueup/";
const FILES = ["trueup", "intents"].flatMap((name) => [`mutation-${name}/index.html`, `mutation-${name}/score.json`]);

const [site] = process.argv.slice(2);

if (site === undefined) {
  process.stderr.write("name the folder that holds the built site\n");
  process.exit(1);
}

const list = (...args) => JSON.parse(execFileSync("gh", [...args, "--limit", "100"], { encoding: "utf8" }));

function findLastMergedRun() {
  const merged = list("pr", "list", "--state", "merged", "--base", "main", "--json", "headRefOid,mergedAt");
  const runs = list("run", "list", "--workflow", "mutation.yml", "--event", "pull_request", "--status", "success", "--json", "headSha,databaseId");

  // anyone can open a pull request, so a run counts only when its commit was merged
  return merged
    .toSorted((one, other) => other.mergedAt.localeCompare(one.mergedAt))
    .map(({ headRefOid }) => runs.find(({ headSha }) => headSha === headRefOid))
    .find((run) => run !== undefined);
}

function downloadReports(run) {
  const args = ["run", "download", String(run.databaseId), "--pattern", "mutation-*", "--dir", site];
  return spawnSync("gh", args, { stdio: "inherit" }).status === 0;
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

const lastMerged = findLastMergedRun();

if (lastMerged !== undefined && downloadReports(lastMerged)) {
  process.stdout.write(`took the mutation reports of run ${lastMerged.databaseId}\n`);
} else {
  // GitHub deletes the files of a run after a while, and the published copy stays
  await Promise.all(FILES.map(copyPublished));
}
