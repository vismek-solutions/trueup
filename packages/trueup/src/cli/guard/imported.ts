import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createResolver } from "../../adapters/oxc-resolve.ts";
import { parseModule } from "../../adapters/parse/oxc-parse.ts";
import { sourceFor } from "../../config/specifiers.ts";
import { isInstalled } from "../../config/written/rules.ts";
import type { ImportStatement } from "../../ports/module-record.ts";
import type { ResolveSpecifier } from "../../ports/resolve.ts";

const BY_PATH = /^[./#]/;
const SCRIPT = /\.[cm]?[jt]s$/;

const bringsCode = ({ specifier, bindings }: ImportStatement): boolean =>
  BY_PATH.test(specifier) && bindings.some(({ kind }) => kind === "value");

const specifiersIn = (file: string): readonly string[] => {
  if (!SCRIPT.test(file)) return [];
  try {
    return parseModule(file, readFileSync(file, "utf8"))
      .imports.filter(bringsCode)
      .map(({ specifier }) => specifier);
  } catch {
    return [];
  }
};

// Node prefers the name as written, so a file that arrives there later would run instead of its source
const writtenPathsOf = (file: string, specifier: string): readonly string[] => {
  if (specifier.startsWith("#")) return [];
  const source = sourceFor(specifier);
  return [specifier, ...(source === null ? [] : [source])].map((name) => resolve(dirname(file), name));
};

const placesOf = (file: string, specifier: string, locate: ResolveSpecifier): readonly string[] => {
  const found = locate(file, specifier);
  const located = found.kind === "path" ? [found.path] : [];
  return [...writtenPathsOf(file, specifier), ...located].filter((path) => !isInstalled(path));
};

/** The given files and all that they import by path, directly or through another file. Nothing in them runs. */
export const withImports = (files: readonly string[]): readonly string[] => {
  const locate = createResolver();
  const reached = new Set(files);
  for (const file of reached) {
    for (const specifier of specifiersIn(file)) {
      for (const path of placesOf(file, specifier, locate)) reached.add(path);
    }
  }
  return [...reached];
};
