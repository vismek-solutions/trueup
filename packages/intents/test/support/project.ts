import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runIntents } from "../../src/index.ts";
import type { Results } from "../../src/evidence/results.ts";
import type { JudgedClaim } from "../../src/status/model.ts";

const FIXTURES = fileURLToPath(new URL("../fixtures", import.meta.url));
const VITEST = join(dirname(createRequire(import.meta.url).resolve("vitest/package.json")), "vitest.mjs");
const COMMITTER = ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "core.safecrlf=false"];

export interface Answer {
  readonly exit: number;
  readonly said: string;
}

export interface Project {
  readonly runTests: (...flags: string[]) => string;
  readonly ask: (...argv: string[]) => Answer;
  readonly check: () => Answer;
  readonly claim: (id: string) => JudgedClaim | undefined;
  readonly write: (file: string, text: string) => void;
  readonly remove: (file: string) => void;
  readonly replaceFolder: (folder: string, text: string) => void;
  readonly seal: (file: string) => void;
  readonly git: (...args: string[]) => string;
  readonly commit: () => void;
  readonly rewriteResults: (change: (results: Results) => Results) => void;
  readonly discard: () => void;
}

export const projectFrom = (fixture: string): Project => {
  const root = mkdtempSync(join(FIXTURES, `${fixture}-run-`));
  cpSync(join(FIXTURES, fixture), root, { recursive: true });
  const git = (...args: string[]): string =>
    execFileSync("git", ["-C", root, ...COMMITTER, ...args], { encoding: "utf8" }).trim();
  git("init", "--quiet");
  const results = join(root, "results.json");

  const ask = (...argv: string[]): Answer => {
    const lines: string[] = [];
    const exit = runIntents({ cwd: root, argv, write: (line) => lines.push(line) });
    return { exit, said: lines.join("\n") };
  };

  return {
    runTests: (...flags) => {
      const ran = spawnSync(process.execPath, [VITEST, "run", ...flags], { cwd: root, encoding: "utf8" });
      return `${ran.stdout}${ran.stderr}`;
    },
    ask,
    check: () => ask("check", "--results=results.json"),
    claim: (id) => {
      const { intents } = JSON.parse(ask("check", "--results=results.json", "--json").said);
      return intents[0].claims.find((claim: JudgedClaim) => claim.id === id);
    },
    write: (file, text) => {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    },
    remove: (file) => rmSync(join(root, file)),
    replaceFolder: (folder, text) => {
      rmSync(join(root, folder), { recursive: true });
      writeFileSync(join(root, folder), text);
    },
    seal: (file) => chmodSync(join(root, file), 0),
    git,
    commit: () => {
      git("add", "--all");
      git("commit", "--quiet", "--message", "work");
    },
    rewriteResults: (change) =>
      writeFileSync(results, JSON.stringify(change(JSON.parse(readFileSync(results, "utf8"))))),
    discard: () => rmSync(root, { recursive: true, force: true }),
  };
};
