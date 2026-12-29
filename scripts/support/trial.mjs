import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const AUTHOR = ["-c", "user.name=trial", "-c", "user.email=trial@example.test"];

const print = (title, text) => process.stdout.write(`\n=== ${title}\n${text.trim()}\n`);

const rulebook = (config) =>
  `import { defineConfig } from "@vismek-solutions/trueup";\n\nexport default defineConfig(${JSON.stringify(config, null, 2)});\n`;

const messageIn = (answer) => {
  if (answer === "") return "(silent)";
  const { permissionDecisionReason, additionalContext } = JSON.parse(answer).hookSpecificOutput;
  return permissionDecisionReason ?? additionalContext;
};

export const trialsIn = (project) => {
  // the guard compares real paths, and the temporary folder of macOS stands behind a link
  const home = realpathSync(project);
  const installed = join(home, "node_modules/@vismek-solutions/trueup");
  const entry = join(installed, JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).bin.trueup);

  const trial = (name, files) => {
    const root = join(home, "trials", name);
    const node = (args, input) => spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", input });
    const git = (...args) => execFileSync("git", [...AUTHOR, ...args], { cwd: root });

    const write = (path, text) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };

    const printRun = (title, ...args) => {
      const { stdout, stderr, status } = node([entry, ...args]);
      print(`${name}: ${title} (exit ${status})`, stdout + stderr);
    };

    const printGuard = (title, call) => {
      const { stdout, stderr } = node([entry, "guard"], JSON.stringify({ session_id: name, cwd: root, ...call }));
      print(`${name}: ${title}`, messageIn(stdout) + stderr);
    };

    const runTests = () => node([join(home, "node_modules/vitest/vitest.mjs"), "run"]);

    const commit = (message) => {
      if (!existsSync(join(root, ".git"))) git("init", "--quiet", "--initial-branch=main");
      git("add", "--all");
      git("commit", "--quiet", "--message", message);
    };

    write("package.json", '{ "name": "trial", "private": true, "type": "module" }\n');
    for (const [path, text] of Object.entries(files)) write(path, text);
    return { root, write, git, commit, runTests, printRun, printGuard };
  };

  return { trial, rulebook };
};
