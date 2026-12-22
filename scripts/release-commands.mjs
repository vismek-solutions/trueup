import { execFileSync } from "node:child_process";

const PACKAGES = ["@vismek-solutions/trueup", "@vismek-solutions/trueup-intents"];

const [tag = "latest"] = process.argv.slice(2);

const waitingFor = (name) => {
  const listed = execFileSync("npm", ["stage", "list", name, "--json"], { encoding: "utf8" });
  return JSON.parse(listed)
    .filter((entry) => entry.tag === tag && entry.status === "staged")
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt));
};

const commandsFor = (name) =>
  waitingFor(name).map((entry, index) =>
    index === 0
      ? `npm stage approve ${entry.id}  # ${name} ${entry.version} under ${tag}\n`
      : `npm stage reject ${entry.id}  # ${name} ${entry.version}, superseded\n`,
  );

const commands = PACKAGES.flatMap(commandsFor);

if (commands.length === 0) {
  process.stderr.write(`nothing is staged under ${tag}\n`);
  process.exit(1);
}

process.stdout.write(commands.join(""));
