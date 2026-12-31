import { basename, dirname, extname, relative, sep } from "node:path";
import { baselinePathIn, readBaseline } from "../adapters/baseline-file.ts";
import { IGNORED_DIRECTORIES, SOURCE_EXTENSIONS, namedAsset } from "../adapters/node-files.ts";
import { inspect, type Overlay } from "../main.ts";
import { loadConfig, type LoadedConfig, resolveInclude, upwardsFrom } from "../config/load.ts";
import { configIn } from "../config/member-folders.ts";
import { messageOf } from "../config/specifiers.ts";
import type { ResolvedConfig } from "../config/model.ts";
import { rootsAbove } from "../config/roots.ts";
import { isWritten, misnamedConfigIn } from "../config/written/read.ts";
import { checkoutAt } from "../paths/checkout.ts";
import { toPosix } from "../paths/posix.ts";
import type { Baseline } from "../ports/baseline.ts";
import { DEFAULT_COMMAND } from "../report/invocation.ts";
import { type CommandInput, EXIT_BAD_RULEBOOK, EXIT_NO_CONFIG } from "./command.ts";

export interface Analysable {
  readonly root: string;
  readonly config: ResolvedConfig;
  readonly roots: readonly string[];
}

const skipsDirectoryOf = (root: string, config: ResolvedConfig, path: string): boolean => {
  const skipped = new Set(config.ignoreDirectories ?? IGNORED_DIRECTORIES);
  const segments = relative(root, path).split(sep).slice(0, -1);
  return segments.some((segment) => skipped.has(segment));
};

const sitsInWorktree = (roots: readonly string[], path: string): boolean => {
  for (let directory = dirname(path); !roots.includes(directory); directory = dirname(directory)) {
    if (checkoutAt(directory) === "worktree") return true;
    if (directory === dirname(directory)) return false;
  }
  return false;
};

export const readAsAsset = ({ root, config }: Analysable, path: string): boolean =>
  namedAsset(root, config.assets ?? [])(path);

export const unanalysed = ({ root, config, roots }: Analysable, path: string): string | null => {
  const extensions = config.extensions ?? SOURCE_EXTENSIONS;
  if (!extensions.includes(extname(path)) && !readAsAsset({ root, config, roots }, path)) {
    return `the analysis reads ${extensions.join(", ")}, and this is not one of them`;
  }
  if (!roots.some((entry) => path === entry || path.startsWith(`${entry}${sep}`))) {
    return "it sits outside the roots the analysis reads";
  }
  if (skipsDirectoryOf(root, config, path)) return "it sits in a directory the analysis skips";
  return sitsInWorktree(roots, path) ? "it sits in another git worktree, which has a check of its own" : null;
};

export const refusedArguments = (
  argv: readonly string[],
  usage: string,
  write: (line: string) => void,
): boolean => {
  if (argv.length === 0) return false;

  write(`unrecognised: ${argv.join(" ")}`);
  write(`usage: ${DEFAULT_COMMAND} ${usage}`);
  return true;
};

interface UnreadFile {
  readonly name: string;
  readonly failure: unknown;
  readonly consequence: string;
}

const tellUnread = (write: CommandInput["write"], { name, failure, consequence }: UnreadFile): void => {
  write(`the ${name} was found but could not be read, so nothing was checked`);
  for (const line of messageOf(failure).split("\n")) write(`  ${line}`);
  write(`  ${consequence}`);
};

/** What to say about a `trueup.yaml` that an older configuration in its folder keeps out of force. */
export const shadowedNotice = (root: string, path: string): string | null => {
  const counts = configIn(dirname(path));
  if (!isWritten(path) || counts === null || isWritten(counts)) return null;

  const older = basename(counts);
  return `${toPosix(relative(root, path))} is not in force: ${older} counts while both files are there. Delete ${older} to switch to the new file.`;
};

const noRulebookAbove = (cwd: string): string => {
  for (const directory of upwardsFrom(cwd)) {
    const misnamed = misnamedConfigIn(directory);
    if (misnamed !== null) return misnamed;
  }
  return "no trueup.config.ts or trueup.yaml found";
};

export type RulebookRequest = Pick<CommandInput, "cwd" | "config" | "write">;

export const rulebookIn = async ({ cwd, config, write }: RulebookRequest): Promise<LoadedConfig | number> => {
  const path = config ?? (await rootsAbove(cwd))[0]?.path;
  if (path === undefined) {
    write(noRulebookAbove(cwd));
    return EXIT_NO_CONFIG;
  }

  try {
    return await loadConfig(path);
  } catch (failure) {
    tellUnread(write, {
      name: "rulebook",
      failure,
      consequence: "Until it loads, every rule it declares is off, and no run will say so.",
    });
    return EXIT_BAD_RULEBOOK;
  }
};

export const baselineIn = (root: string, write: CommandInput["write"]): Baseline | number => {
  try {
    return readBaseline(baselinePathIn(root));
  } catch (failure) {
    tellUnread(write, {
      name: "baseline",
      failure,
      consequence:
        "A merge conflict left in the file is the usual cause. Until it loads, no run can tell an accepted problem from a new one.",
    });
    return EXIT_BAD_RULEBOOK;
  }
};

const projectFor = ({ config, root }: LoadedConfig, rulebooks: readonly string[], overlay?: Overlay) =>
  inspect({
    root,
    roots: resolveInclude(root, config.include),
    zones: config.zones,
    extensions: config.extensions,
    externals: config.externals,
    ignoreDirectories: config.ignoreDirectories,
    assets: config.assets,
    ignoreFiles: rulebooks,
    overlay,
  });

export interface Opened {
  readonly config: ResolvedConfig;
  readonly root: string;
  readonly project: ReturnType<typeof inspect>;
  readonly rulebooks: readonly string[];
  readonly shadowed: LoadedConfig["shadowed"];
  readonly owns: LoadedConfig["owns"];
}

export const openedIn = async (asked: RulebookRequest, overlay?: Overlay): Promise<Opened | number> => {
  const loaded = await rulebookIn(asked);
  if (typeof loaded === "number") return loaded;

  const rulebooks = [loaded.path, ...loaded.memberConfigs];
  return {
    config: loaded.config,
    root: loaded.root,
    project: projectFor(loaded, rulebooks, overlay),
    rulebooks,
    shadowed: loaded.shadowed,
    owns: loaded.owns,
  };
};
