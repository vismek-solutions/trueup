import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInit } from "../../src/cli/init/run.ts";
import { fixtureAt } from "./fixtures.ts";

export const CONFIG = "trueup.config.ts";

export const staged = (name: string): string => {
  const directory = mkdtempSync(join(tmpdir(), "trueup-init-"));
  cpSync(fixtureAt(name), directory, { recursive: true });
  return directory;
};

export const initIn = (cwd: string, argv: readonly string[] = []) => {
  const lines: string[] = [];
  const code = runInit({ cwd, argv, write: (line) => lines.push(line) });
  return { code, said: lines.join("\n") };
};

export const configAt = (...segments: readonly string[]): string => readFileSync(join(...segments), "utf8");
