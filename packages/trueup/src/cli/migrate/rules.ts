import { readFileSync, realpathSync } from "node:fs";
import { dirname, relative } from "node:path";
import { createResolver } from "../../adapters/oxc-resolve.ts";
import { parseModule } from "../../adapters/parse/oxc-parse.ts";
import type { MemberConfig } from "../../config/model.ts";
import { ruleFileOf, rulesExportedBy } from "../../config/written/rules.ts";
import { toPosix } from "../../paths/posix.ts";
import { RULEBOOK } from "../../paths/rulebook.ts";
import type { ImportStatement } from "../../ports/module-record.ts";

/** A module that a `trueup.yaml` can name, with the rules it exports. */
export interface RuleSource {
  readonly use: string;
  readonly rules: NonNullable<MemberConfig["rules"]>;
}

const SCRIPT = /\.[cm]?[jt]s$/;

const handsOverValues = ({ form, bindings }: ImportStatement): boolean =>
  bindings.some(({ kind, local }) => kind === "value" && (form === "re-export" || local !== ""));

const specifiersIn = (file: string): readonly string[] =>
  parseModule(file, readFileSync(file, "utf8"))
    .imports.filter(handsOverValues)
    .map(({ specifier }) => specifier);

const packageRules = async (configPath: string, use: string): Promise<RuleSource["rules"]> => {
  try {
    return await rulesExportedBy(ruleFileOf(configPath, { use }));
  } catch {
    return [];
  }
};

const fromFolder = (folder: string, file: string): string => {
  const path = toPosix(relative(folder, file));
  return path.startsWith("../") ? path : `./${path}`;
};

/** Follows the imports of a configuration, nearest first. All of them ran when it was loaded. */
export const ruleSourcesOf = async (configPath: string): Promise<readonly RuleSource[]> => {
  const folder = realpathSync(dirname(configPath));
  const resolve = createResolver();
  const files = new Set<string>([configPath]);
  const packages = new Set<string>();

  for (const file of files) {
    for (const specifier of specifiersIn(file)) {
      if (!/^[./#]/.test(specifier)) {
        packages.add(specifier);
        continue;
      }
      const found = resolve(file, specifier);
      if (found.kind === "path" && SCRIPT.test(found.path)) files.add(found.path);
    }
  }

  const own = [...files].filter((file) => !RULEBOOK.isNamedBy(file));
  return await Promise.all([
    ...own.map(async (file) => ({ use: fromFolder(folder, file), rules: await rulesExportedBy(file) })),
    ...[...packages].map(async (use) => ({ use, rules: await packageRules(configPath, use) })),
  ]);
};
