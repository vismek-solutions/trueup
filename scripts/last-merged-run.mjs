import { execFileSync, spawnSync } from "node:child_process";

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

export function downloadFromLastMergedRun(selection, folder) {
  const run = findLastMergedRun();
  if (run === undefined) return false;

  const args = ["run", "download", String(run.databaseId), ...selection, "--dir", folder];
  if (spawnSync("gh", args, { stdio: "inherit" }).status !== 0) return false;

  process.stdout.write(`took the mutation results of run ${run.databaseId}\n`);
  return true;
}
