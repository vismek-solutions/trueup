import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  CONFIG_FORMAT,
  type ParsedConfig,
  type Problem,
  type WrittenMember,
  type WrittenRoot,
} from "@vismek-solutions/trueup-schema";

export type WrittenRule = NonNullable<WrittenRoot["rules"]>[number];

export class NewerFormat extends Error {}

export const isWritten = (path: string): boolean => basename(path).toLowerCase() === CONFIG_FORMAT.file;

const sentenceOf = ({ file, line, says, fix }: Problem): string => {
  const place = line === undefined ? file : `${file}:${line}`;
  return `${place}: ${says}. ${fix.charAt(0).toUpperCase()}${fix.slice(1)}.`;
};

export const misnamedConfigIn = (directory: string): string | null => {
  const path = join(directory, CONFIG_FORMAT.misnamedFile);
  return existsSync(path) ? sentenceOf(CONFIG_FORMAT.misnamed(path)) : null;
};

/** The `trueup.yaml` that another configuration in its folder keeps out of force. */
export const shadowedBy = (configPath: string): string | null => {
  const beside = join(dirname(configPath), CONFIG_FORMAT.file);
  return !isWritten(configPath) && existsSync(beside) ? beside : null;
};

const configFrom = <Config>(path: string, parsed: ParsedConfig<Config>): Config => {
  if (parsed.kind === "valid") return parsed.config;
  if (parsed.kind === "invalid") throw new Error(parsed.problems.map(sentenceOf).join("\n"));

  throw new NewerFormat(
    `${path} is written in format ${parsed.format}, and this version of trueup reads up to format ${parsed.reads}. Update trueup.`,
  );
};

export const writtenRootAt = (path: string): WrittenRoot =>
  configFrom(path, CONFIG_FORMAT.parseRoot(path, readFileSync(path, "utf8")));

export const writtenMemberAt = (path: string): WrittenMember =>
  configFrom(path, CONFIG_FORMAT.parseMember(path, readFileSync(path, "utf8")));
