import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { downloadFromLastMergedRun } from "./last-merged-run.mjs";

const PUBLISHED = "https://vismek-solutions.github.io/trueup/";
const FILES = ["trueup", "intents"].flatMap((name) => [`mutation-${name}/index.html`, `mutation-${name}/score.json`]);

const [site] = process.argv.slice(2);

if (site === undefined) {
  process.stderr.write("name the folder that holds the built site\n");
  process.exit(1);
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

if (!downloadFromLastMergedRun(["--pattern", "mutation-*"], site)) {
  // GitHub deletes the files of a run after a while, and the published copy stays
  await Promise.all(FILES.map(copyPublished));
}
