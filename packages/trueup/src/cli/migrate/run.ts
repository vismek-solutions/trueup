import { relative } from "node:path";
import type { ConfigKind } from "../../config/keys.ts";
import { type LoadedConfig, resolveInclude } from "../../config/load.ts";
import { messageOf } from "../../config/specifiers.ts";
import { isWritten } from "../../config/written/read.ts";
import { toPosix } from "../../paths/posix.ts";
import { type CommandInput, EXIT_BAD_USAGE, EXIT_CLEAN, EXIT_ERRORS } from "../command.ts";
import { baselineIn, refusedArguments, rulebookIn } from "../preamble.ts";
import { type Drafted, draftOf } from "./draft.ts";
import { writeAllOrNone } from "./files.ts";
import { type Migrated, notesFor } from "./notes.ts";

type Write = CommandInput["write"];
type Blocked = Extract<Drafted, { kind: "blocked" }>;

interface OldConfig {
  readonly path: string;
  readonly kind: ConfigKind;
}

const oldConfigsIn = ({ path, memberConfigs }: LoadedConfig): readonly OldConfig[] =>
  [{ path, kind: "root" } as const, ...memberConfigs.map((member) => ({ path: member, kind: "member" }) as const)].filter(
    (config) => !isWritten(config.path),
  );

const tellBlocked = (blocked: readonly Blocked[], shown: Migrated["shown"], write: Write): void => {
  write(`nothing was written, because trueup.yaml cannot say the same as ${blocked.length === 1 ? "this file" : "these files"} yet`);
  for (const { from, problems } of blocked) {
    write("");
    write(shown(from));
    for (const problem of problems) write(`  ${problem}`);
  }
};

const tellWritten = (migrated: Migrated, write: Write): void => {
  const { drafts, shown } = migrated;
  for (const { to } of drafts) write(`wrote ${shown(to)}`);

  write("");
  write("The old files are unchanged and still in force. Deleting them is the switch:");
  for (const { from } of drafts) write(`  ${shown(from)}`);

  const notes = notesFor(migrated);
  if (notes.length === 0) return;
  write("");
  write("Before you delete them:");
  for (const line of notes) write(line);
};

export async function runMigrate({ cwd, argv, write }: CommandInput): Promise<number> {
  if (refusedArguments(argv, "migrate", write)) return EXIT_BAD_USAGE;

  const loaded = await rulebookIn({ cwd, write });
  if (typeof loaded === "number") return loaded;

  const { root } = loaded;
  const shown = (path: string): string => toPosix(relative(cwd, path));
  const old = oldConfigsIn(loaded);
  const there = old.length === 0 ? [loaded.path, ...loaded.memberConfigs] : loaded.shadowed;
  if (there.length > 0) {
    for (const path of there) write(`${shown(path)} already exists, so nothing was written`);
    return EXIT_BAD_USAGE;
  }

  const baseline = baselineIn(root, write);
  if (typeof baseline === "number") return baseline;

  const drafted = await Promise.all(old.map(({ path, kind }) => draftOf(path, kind, root)));
  const blocked = drafted.filter((entry) => entry.kind === "blocked");
  if (blocked.length > 0) {
    tellBlocked(blocked, shown, write);
    return EXIT_ERRORS;
  }

  const drafts = drafted.flatMap((entry) => (entry.kind === "ready" ? [entry.draft] : []));
  try {
    writeAllOrNone(drafts);
  } catch (failure) {
    write(`a file could not be written, so no new file was left behind: ${messageOf(failure)}`);
    return EXIT_ERRORS;
  }

  const analysed = { root, config: loaded.config, roots: resolveInclude(root, loaded.config.include) };
  tellWritten({ analysed, drafts, baseline, shown }, write);
  return EXIT_CLEAN;
}
