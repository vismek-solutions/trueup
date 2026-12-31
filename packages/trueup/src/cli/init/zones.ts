import { existsSync } from "node:fs";
import { extname, relative } from "node:path";
import type { WrittenMember } from "@vismek-solutions/trueup-schema";
import picomatch from "picomatch";
import { filesUnder, SOURCE_EXTENSIONS } from "../../adapters/node-files.ts";
import { exportedFilesIn } from "../../config/exports.ts";
import { toPosix } from "../../paths/posix.ts";

const TEST_DIRECTORIES = ["test", "tests", "__tests__"];

const CATCH_ALL = "app";

const SOURCE_ROOT = "src/";

const GLOBBED = /[*?[\]{}!]/;

export type Zone = WrittenMember["zones"][number];

export const sourceFilesIn = (directory: string): readonly string[] => {
  if (!existsSync(directory)) return [];

  const isSource = (path: string): boolean => SOURCE_EXTENSIONS.includes(extname(path));
  return filesUnder({ roots: [directory], wanted: isSource }).map((path) => toPosix(relative(directory, path)));
};

const unique = (values: readonly string[]): readonly string[] => [...new Set(values)];

const freeName = (base: string, taken: ReadonlySet<string>, suffix = 1): string => {
  const candidate = suffix === 1 ? base : `${base}${suffix}`;
  return taken.has(candidate) ? freeName(base, taken, suffix + 1) : candidate;
};

const groupsUnder = (files: readonly string[], prefix: string): readonly string[] =>
  unique(
    files
      .filter((file) => file.startsWith(prefix) && file.slice(prefix.length).includes("/"))
      .map((file) => file.slice(prefix.length, file.indexOf("/", prefix.length))),
  );

const doorsIn = (directory: string, files: readonly string[]): readonly Zone[] => {
  const surface = exportedFilesIn(directory);
  if (surface === null) return [];

  const published = unique(
    surface.files
      .map((entry) => toPosix(relative(directory, entry.file)))
      .filter((pattern) => files.includes(pattern)),
  );

  return published.length === 0 ? [] : [{ name: "api", patterns: published, role: "api" }];
};

const zonesOver = (directory: string, files: readonly string[]): readonly Zone[] => {
  const taken = new Set<string>();
  const claim = (zone: Zone): Zone => {
    const name = freeName(zone.name, taken);
    taken.add(name);
    return { ...zone, name };
  };

  const doors = doorsIn(directory, files).map(claim);
  const tests = claim({
    name: "spec",
    patterns: [...TEST_DIRECTORIES.map((name) => `${name}/**`), "**/*.test.*", "**/*.spec.*"],
    role: "tests",
  });

  const nested = groupsUnder(files, SOURCE_ROOT).map((name) =>
    claim({ name, patterns: [`${SOURCE_ROOT}${name}/**`] }),
  );
  const beside = groupsUnder(files, "")
    .filter((name) => name !== "src")
    .map((name) => claim({ name, patterns: [`${name}/**`] }));

  return [...doors, tests, ...nested, ...beside, claim({ name: CATCH_ALL, patterns: ["**"] })];
};

const claiming = (zone: Zone, left: Set<string>): Zone => {
  const kept: string[] = [];

  for (const pattern of zone.patterns) {
    const matches = picomatch(pattern);
    const owned = [...left].filter((file) => matches(file));
    if (owned.length === 0) continue;

    for (const file of owned) left.delete(file);
    kept.push(pattern);
  }

  return { ...zone, patterns: kept };
};

export const zonesFor = (directory: string, files: readonly string[]): readonly Zone[] => {
  const left = new Set(files);
  const kept = zonesOver(directory, files)
    .map((zone) => claiming(zone, left))
    .filter(({ patterns }) => patterns.length > 0);

  return kept.length > 0 ? kept : [{ name: CATCH_ALL, patterns: ["**"] }];
};

export const topDirectoriesIn = (patterns: readonly string[]): readonly string[] =>
  unique(
    patterns.flatMap((pattern) => {
      const head = pattern.includes("/") ? pattern.slice(0, pattern.indexOf("/")) : pattern;
      return head === "" || GLOBBED.test(head) ? [] : [head];
    }),
  );
