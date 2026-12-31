import { readFileSync } from "node:fs";
import { findPackageJSON } from "node:module";
import { pathToFileURL } from "node:url";
import type { AgreedPackages } from "../../claims/rule-packages.ts";
import { isWritten, writtenMemberAt, writtenRootAt, type WrittenRule } from "./read.ts";

const packageOf = ({ use }: WrittenRule): string =>
  use
    .split("/")
    .slice(0, use.startsWith("@") ? 2 : 1)
    .join("/");

const versionFrom = (configPath: string, name: string): string | null => {
  try {
    const manifest = findPackageJSON(name, pathToFileURL(configPath));
    return manifest === undefined ? null : JSON.parse(readFileSync(manifest, "utf8")).version;
  } catch {
    return null;
  }
};

/** Looks each package up from every configuration that uses it, since two packages of a workspace can hold two versions. */
export const agreedPackagesIn = (
  rootPath: string,
  memberPaths: readonly string[],
): AgreedPackages | undefined => {
  if (!isWritten(rootPath)) return undefined;

  const { rulePackages, rules = [] } = writtenRootAt(rootPath);
  if (rulePackages === undefined) return undefined;

  const readers = [
    { path: rootPath, rules },
    ...memberPaths.filter(isWritten).map((path) => ({ path, rules: writtenMemberAt(path).rules ?? [] })),
  ].map((reader) => ({ path: reader.path, uses: new Set(reader.rules.map(packageOf)) }));

  const packages = Object.entries(rulePackages).map(([name, wanted]) => {
    const users = readers.filter(({ uses }) => uses.has(name)).map(({ path }) => path);
    const found = (users.length === 0 ? [rootPath] : users).map((path) => versionFrom(path, name));
    return { name, wanted, installed: [...new Set(found.filter((version) => version !== null))] };
  });
  return { configPath: rootPath, packages };
};
