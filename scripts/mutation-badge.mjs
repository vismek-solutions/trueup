import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [folder] = process.argv.slice(2);

if (folder === undefined) {
  process.stderr.write("name the folder that holds mutation.json\n");
  process.exit(1);
}

const { files } = JSON.parse(readFileSync(join(folder, "mutation.json"), "utf8"));
const statuses = Object.values(files).flatMap(({ mutants }) => mutants.map(({ status }) => status));

const count = (...wanted) => statuses.filter((status) => wanted.includes(status)).length;
const caught = count("Killed", "Timeout");
const missed = count("Survived", "NoCoverage");

// the shape shields.io reads from an endpoint badge
const badge = {
  schemaVersion: 1,
  label: "mutation score",
  message: `${Math.floor((100 * caught) / (caught + missed))}%`,
  color: "blue",
};

writeFileSync(join(folder, "score.json"), JSON.stringify(badge));
process.stdout.write(`${badge.message}, ${caught} of ${caught + missed} caught\n`);
