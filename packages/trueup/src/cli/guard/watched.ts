import { join } from "node:path";
import picomatch from "picomatch";
import { baselinePathIn } from "../../adapters/baseline-file.ts";
import { hookSettingsIn } from "../../adapters/commands/hook-settings.ts";
import { hookStatesAt, statesAt, type Watched, type WatchedRoot } from "../../adapters/commands/ledger.ts";
import { within } from "../../adapters/git/worktrees.ts";
import { filesUnder } from "../../adapters/node-files.ts";
import { upwardsFrom } from "../../config/load.ts";
import { memberDirectories, rulebookPathsIn } from "../../config/member-folders.ts";
import { exceptionsIn, listedIn, pathsIn, rulebookGuarded } from "../../guard/protected.ts";
import type { FileStates } from "../../ports/protection.ts";
import { rootsFrom, type Start } from "./asked.ts";
import { withImports } from "./imported.ts";

// the command may have removed the folder that is searched here
const orNone = (search: () => readonly string[]): readonly string[] => {
  try {
    return search();
  } catch {
    return [];
  }
};

const foldersOf = ({ root, members }: WatchedRoot): readonly string[] => [
  root,
  ...orNone(() => memberDirectories(root, members)),
];

export const watchedFrom = async (start: Start): Promise<Watched> => {
  const found = await rootsFrom(start);
  const guarded = found.filter(({ rules }) => rulebookGuarded(rules?.protect));
  const { cwd, project = cwd } = start;
  const roots = guarded.map(({ root, rules }) => ({
    root,
    members: rules?.members ?? [],
    protect: pathsIn(rules?.protect),
    except: exceptionsIn(rules?.protect),
    ruleFiles: orNone(() => withImports(rules?.ruleFiles() ?? [])),
  }));

  return {
    roots,
    folders: guarded.length < found.length ? [] : [...upwardsFrom(cwd), ...upwardsFrom(project)],
    settings: roots.flatMap(foldersOf).flatMap(hookSettingsIn),
  };
};

const NEVER_SEARCHED = [".git", "node_modules"];

const listedAt = (root: string, pattern: string): readonly string[] => {
  const { base, isGlob } = picomatch.scan(pattern);
  if (!isGlob) return [join(root, pattern)];

  return orNone(() =>
    filesUnder({
      roots: [join(root, base)],
      ignoreDirectories: NEVER_SEARCHED,
      wanted: listedIn(root, [pattern]),
    }),
  );
};

// notes an older version left behind name no settings, no exceptions and no rule files
const heldIn = (roots: readonly WatchedRoot[]): ((path: string) => boolean) => {
  const holders = roots.map(({ root, except = [] }) => ({ root, opens: listedIn(root, except) }));
  return (path) => holders.find(({ root }) => within(root, path))?.opens(path) !== true;
};

export const statesOf = ({ roots, folders, settings = [] }: Watched): FileStates => {
  const isHeld = heldIn(roots);
  const files = [
    ...folders.flatMap(rulebookPathsIn),
    ...roots.flatMap((watched) => [
      baselinePathIn(watched.root),
      ...foldersOf(watched).flatMap(rulebookPathsIn),
      ...watched.protect.flatMap((pattern) => listedAt(watched.root, pattern)),
      ...(watched.ruleFiles ?? []),
    ]),
  ];
  return { ...hookStatesAt(settings.filter(isHeld)), ...statesAt(files.filter(isHeld)) };
};
