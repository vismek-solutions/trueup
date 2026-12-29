import { relative, resolve } from "node:path";
import { toPosix } from "../../paths/posix.ts";
import { within } from "../git/worktrees.ts";
import { stringOf } from "../tool-output.ts";
import { serenaGlob } from "./glob.ts";

export interface SweptFile {
  readonly root: string;
  readonly path: string;
  readonly text: string;
}

/** Whether a replacement across files would change this one. In doubt it would. */
export type Reaches = (file: SweptFile) => boolean;

// JavaScript reads these too and means something else, such as an empty class for a leading closing bracket
const PYTHON_ONLY = /\\[AZzNUa]|\{,\d*\}|(?<!\\)(?:\\\\)*\[\^?\]/;

// a letter with an accent is a word character in Python alone
const ACCENTED = /(?!\w)[\p{L}\p{N}]/gu;

const unaccented = (text: string): string => text.replace(ACCENTED, "x");

const readOrNull = <T>(read: () => T): T | null => {
  try {
    return read();
  } catch {
    return null;
  }
};

const holding = (needle: string, mode: unknown): ((text: string) => boolean) => {
  if (mode !== "regex") return (text) => text.includes(needle);

  const expression = PYTHON_ONLY.test(needle) ? null : readOrNull(() => new RegExp(needle, "ms"));
  return (text) => expression === null || expression.test(text) || expression.test(unaccented(text));
};

const globIn = (value: unknown): ((path: string) => boolean) | null => {
  const glob = (stringOf(value) ?? "").trim();
  return glob === "" ? null : readOrNull(() => serenaGlob(glob));
};

const sameCase = (path: string): string => path.toLowerCase();

export const reachOf = (input: Record<string, unknown>): Reaches | null => {
  const needle = stringOf(input.needle);
  if (needle === null || input.dry_run === true) return null;

  const scope = (stringOf(input.relative_path) ?? "").trim();
  const included = globIn(input.paths_include_glob);
  const excluded = globIn(input.paths_exclude_glob);
  const picked = Array.isArray(input.occurrence_ids) ? input.occurrence_ids.map(String).map(toPosix) : null;
  const holds = holding(needle, input.mode);

  return ({ root, path, text }) => {
    const name = toPosix(relative(root, path));
    if (!within(sameCase(resolve(root, scope)), sameCase(path))) return false;
    if (included?.(name) === false || excluded?.(name) === true) return false;
    if (picked !== null && !picked.some((id) => id.startsWith(`${name}:`))) return false;
    return holds(text.replaceAll("\r\n", "\n"));
  };
};
