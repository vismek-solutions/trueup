import { cpSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { wrote } from "./repository.ts";

export const FIXTURES = fileURLToPath(new URL("../fixtures", import.meta.url));

export const fixtureAt = (name: string): string => join(FIXTURES, name);

export const copyOfFixture = (name: string): string => {
  const directory = mkdtempSync(join(FIXTURES, `${name}-run-`));
  cpSync(fixtureAt(name), directory, { recursive: true });
  return directory;
};

const temporary: string[] = [];

export const temporaryProject = (files: Readonly<Record<string, string>>): string => {
  // a hook's working directory is always physical, and tmpdir on macOS is a link
  const project = realpathSync(mkdtempSync(join(tmpdir(), "trueup-written-")));
  temporary.push(project);
  for (const [file, text] of Object.entries(files)) wrote(project, file, text);
  return project;
};

export const discardTemporaryProjects = (): void => {
  for (const project of temporary.splice(0)) discard(project);
};

export const yamlOf = (config: object): string => JSON.stringify({ format: 1, ...config });

export const discard = (directory: string): void => rmSync(directory, { recursive: true, force: true });

export const nowhere = async <T>(run: (cwd: string) => Promise<T>): Promise<T> => {
  const empty = mkdtempSync(join(tmpdir(), "trueup-"));
  try {
    return await run(empty);
  } finally {
    discard(empty);
  }
};
