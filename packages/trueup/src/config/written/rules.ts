import { realpathSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { ResolverFactory } from "oxc-resolver";
import type { Rule } from "../../claims/custom.ts";
import { importedFrom, settled } from "../specifiers.ts";
import { isWritten, type WrittenRule } from "./read.ts";

const packages = new ResolverFactory({
  conditionNames: ["node", "import", "default"],
  extensions: [".js", ".mjs", ".ts", ".mts"],
});

const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true;

const INSTALLED = `${sep}node_modules${sep}`;

const isInstalled = (path: string): boolean => path.includes(INSTALLED);

/** Finds the file of a rule and runs nothing in it. */
export const ruleFileOf = (configPath: string, { use }: WrittenRule): string => {
  if (use.startsWith(".")) {
    const path = resolve(dirname(configPath), use);
    if (isFile(path)) return path;
    throw new Error(
      `${configPath}: the rule ${use} is not a file. Write its path from the folder of this configuration, with the ending of the file.`,
    );
  }

  const { path } = packages.resolveFileSync(configPath, use);
  if (path !== undefined) return path;
  throw new Error(
    `${configPath}: the rule ${use} is in no installed package. Install the package, or put ./ in front of a file of this repository.`,
  );
};

const placesOf = (configPath: string, written: WrittenRule): readonly string[] => {
  // a file that is still to be written is named already, and its first text decides as much as a later one
  const named = written.use.startsWith(".") ? [resolve(dirname(configPath), written.use)] : [];
  try {
    const path = ruleFileOf(configPath, written);
    return isInstalled(path) ? [] : [...new Set([path, realpathSync(path)])];
  } catch {
    return named;
  }
};

/** The files of this repository that hold the rules a `trueup.yaml` names. Nothing in them runs. */
export const ruleFilesNamedIn = (
  configPath: string,
  read: (path: string) => { readonly rules?: readonly WrittenRule[] | undefined },
): readonly string[] => {
  if (!isWritten(configPath)) return [];
  try {
    return (read(configPath).rules ?? []).flatMap((rule) => placesOf(configPath, rule));
  } catch {
    return [];
  }
};

const isRule = (value: unknown): value is Rule => {
  if (typeof value !== "object" || value === null) return false;

  const { name, check, guidance } = value as Partial<Record<keyof Rule, unknown>>;
  return typeof name === "string" && typeof check === "function" && ["string", "function"].includes(typeof guidance);
};

export const rulesExportedBy = async (path: string): Promise<readonly Rule[]> => {
  const exported = (await importedFrom(path)) as object;
  return [...new Set(Object.values(exported).filter(isRule))];
};

const NONE =
  "exports no rule. Export the rule that `defineRule` returns, and build a package of rules as ES modules.";

const severalSaid = (rules: readonly Rule[]): string =>
  `exports ${rules.length} rules: ${rules.map(({ name }) => name).join(", ")}. Give each rule a file of its own.`;

const ruleAt = async (configPath: string, written: WrittenRule, root: string): Promise<Rule> => {
  const refused = (said: string): Error => new Error(`${configPath}: the rule ${written.use} ${said}`);

  if (written.use.startsWith(".") && !resolve(dirname(configPath), written.use).startsWith(join(root, sep))) {
    throw refused(
      "lies outside the project. Move the file below the folder of the main configuration, or install the rule as a package.",
    );
  }

  const path = ruleFileOf(configPath, written);
  if (isInstalled(path) && /\.[cm]?ts$/.test(path)) {
    throw refused("is TypeScript inside an installed package, which Node does not run. The package has to ship it as JavaScript.");
  }

  const rules = await rulesExportedBy(path);
  const [rule, ...others] = rules;
  if (rule === undefined) throw refused(NONE);
  if (others.length > 0) throw refused(severalSaid(rules));
  return rule;
};

/** Runs the file of each rule. A path that leads out of `root` is refused before anything runs from there. */
export const rulesFrom = async (
  configPath: string,
  root: string,
  rules: readonly (Rule | WrittenRule)[],
): Promise<readonly Rule[]> => {
  const { values, refusals } = await settled(
    rules.map(async (rule) => ("use" in rule ? ruleAt(configPath, rule, root) : rule)),
  );
  if (refusals.length > 0) throw new Error(refusals.join("\n"));
  return values;
};
