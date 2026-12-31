import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONFIG_FORMAT, type ParsedConfig, type WrittenMember, type WrittenRoot } from "@vismek-solutions/trueup-schema";
import { runInit } from "../../src/cli/init/run.ts";
import { fixtureAt } from "./fixtures.ts";

export const CONFIG = "trueup.yaml";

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

const validIn = <Config>(parsed: ParsedConfig<Config>): Config => {
  if (parsed.kind !== "valid") throw new Error(JSON.stringify(parsed));
  return parsed.config;
};

export const rootIn = (directory: string): WrittenRoot =>
  validIn(CONFIG_FORMAT.parseRoot(CONFIG, configAt(directory, CONFIG)));

export const memberIn = (directory: string, member: string): WrittenMember =>
  validIn(CONFIG_FORMAT.parseMember(CONFIG, configAt(directory, member, CONFIG)));
