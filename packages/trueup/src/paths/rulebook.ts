import { basename } from "node:path";
import { CONFIG_FORMAT } from "@vismek-solutions/trueup-schema";

export interface RulebookNaming {
  /** The names a rulebook may have, in the order they are looked for. */
  readonly names: readonly string[];
  readonly isNamedBy: (path: string) => boolean;
}

const NAMES = ["trueup.config.ts", "trueup.config.js", "trueup.config.mjs", CONFIG_FORMAT.file];

export const RULEBOOK: RulebookNaming = {
  names: NAMES,
  // macOS and Windows open a rulebook by its name in any letter case
  isNamedBy: (path) => NAMES.includes(basename(path).toLowerCase()),
};
