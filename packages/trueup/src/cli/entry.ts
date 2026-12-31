#!/usr/bin/env node
import { resolve } from "node:path";
import { cachedParse } from "../adapters/parse/facts-cache.ts";
import { runActivate } from "./activate/run.ts";
import { runAgentInstructions } from "./agent-instructions.ts";
import type { CommandInput } from "./command.ts";
import { runDocs } from "./docs/run.ts";
import { runExplain } from "./explain/run.ts";
import { runGuard } from "./guard/run.ts";
import { runInit } from "./init/run.ts";
import { runIntentsCommand } from "./intents/run.ts";
import { runCli } from "./main.ts";
import { runMigrate } from "./migrate/run.ts";
import { runText } from "./text/run.ts";

const argv = process.argv.slice(2);
const write = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

type Command = (input: CommandInput) => number | Promise<number>;

const COMMANDS: Record<string, Command> = {
  init: runInit,
  migrate: runMigrate,
  explain: runExplain,
  activate: runActivate,
  "agent-instructions": runAgentInstructions,
  docs: runDocs,
  text: runText,
  intents: runIntentsCommand,
};

const read = async (): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
};

const CONFIG = "--config=";

const READS_NO_RULEBOOK = new Set(["init", "migrate", "docs", "intents"]);

const cwd = process.cwd();
const given = READS_NO_RULEBOOK.has(argv[0] ?? "") ? undefined : argv.find((entry) => entry.startsWith(CONFIG));
const config = given === undefined ? undefined : resolve(cwd, given.slice(CONFIG.length));
const rest = argv.filter((entry) => entry !== given);
const named = COMMANDS[rest[0] ?? ""];

if (named !== undefined) {
  process.exitCode = await named({ cwd, argv: rest.slice(1), config, write });
} else if (rest[0] === "guard") {
  const project = process.env.CLAUDE_PROJECT_DIR;
  process.exitCode = await runGuard({ cwd, project, config, stdin: await read(), write, parsingIn: cachedParse });
} else {
  process.exitCode = await runCli({ cwd, argv: rest, config, write, parsingIn: cachedParse });
}
