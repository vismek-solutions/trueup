import { execFileSync } from "node:child_process";

const PACKAGES = ["@vismek-solutions/trueup", "@vismek-solutions/trueup-intents"];

const [tag = "latest"] = process.argv.slice(2);

const waitingFor = (name) => {
  const listed = execFileSync("npm", ["stage", "list", name, "--json"], { encoding: "utf8" });
  return JSON.parse(listed)
    .filter((entry) => entry.tag === tag)
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt));
};

const commandFor = (name, entry, index) =>
  index === 0
    ? `npm stage approve ${entry.id}  # ${name} ${entry.version} under ${tag}\n`
    : `npm stage reject ${entry.id}  # ${name} ${entry.version}, superseded\n`;

// npm checks a new version before anyone can approve it, and calls it validating until then
const linesFor = (name) => {
  const waiting = waitingFor(name);
  const ready = waiting.filter(({ status }) => status === "staged");
  const unready = waiting.filter(({ status }) => status !== "staged");
  return [
    ...ready.map((entry, index) => commandFor(name, entry, index)),
    ...unready.map(({ version, status }) => `# ${name} ${version} cannot be approved yet, npm calls it ${status}\n`),
  ];
};

const lines = PACKAGES.flatMap(linesFor);

if (lines.length === 0) {
  process.stderr.write(`nothing is staged under ${tag}\n`);
  process.exit(1);
}

process.stdout.write(lines.join(""));
