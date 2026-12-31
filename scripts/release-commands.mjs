import { execFileSync } from "node:child_process";

// the schema goes first, because the other two cannot be installed before it is on npm
const PACKAGES = ["@vismek-solutions/trueup-schema", "@vismek-solutions/trueup", "@vismek-solutions/trueup-intents"];

const stagedFor = (name) =>
  JSON.parse(execFileSync("npm", ["stage", "list", name, "--json"], { encoding: "utf8" }));

// npm checks a new version before anyone can approve it, and calls it validating until then
const lineFor = ({ id, packageName, version, status }) =>
  status === "staged"
    ? `npm stage approve ${id}  # ${packageName} ${version}\n`
    : `# ${packageName} ${version} cannot be approved yet, npm calls it ${status}\n`;

const lines = PACKAGES.flatMap(stagedFor).map(lineFor);

if (lines.length === 0) {
  process.stderr.write("nothing is staged\n");
  process.exit(1);
}

process.stdout.write(lines.join(""));
