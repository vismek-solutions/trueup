import { join } from "node:path";
import picomatch from "picomatch";
import { baselinePathIn } from "../../adapters/baseline-file.ts";
import { statesAt, type Watched } from "../../adapters/commands/ledger.ts";
import { filesUnder } from "../../adapters/node-files.ts";
import { upwardsFrom } from "../../config/load.ts";
import { memberDirectories, rulebookPathsIn } from "../../config/member-folders.ts";
import { listedIn, pathsIn, rulebookGuarded } from "../../guard/protected.ts";
import type { FileStates } from "../../ports/protection.ts";
import { rootsFrom, type Start } from "./asked.ts";

export const watchedFrom = async (start: Start): Promise<Watched> => {
  const roots = await rootsFrom(start);
  const guarded = roots.filter(({ rules }) => rulebookGuarded(rules?.protect));
  const { cwd, project = cwd } = start;

  return {
    roots: guarded.map(({ root, rules }) => ({
      root,
      members: rules?.members ?? [],
      protect: pathsIn(rules?.protect),
    })),
    folders: guarded.length < roots.length ? [] : [...upwardsFrom(cwd), ...upwardsFrom(project)],
  };
};

// the command may have removed the folder that is searched here
const orNone = (search: () => readonly string[]): readonly string[] => {
  try {
    return search();
  } catch {
    return [];
  }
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

export const statesOf = ({ roots, folders }: Watched): FileStates =>
  statesAt([
    ...folders.flatMap(rulebookPathsIn),
    ...roots.flatMap(({ root, members, protect }) => [
      baselinePathIn(root),
      ...[root, ...orNone(() => memberDirectories(root, members))].flatMap(rulebookPathsIn),
      ...protect.flatMap((pattern) => listedAt(root, pattern)),
    ]),
  ]);
