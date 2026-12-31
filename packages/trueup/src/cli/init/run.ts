import { writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { CONFIG_FORMAT } from "@vismek-solutions/trueup-schema";
import { manifestIn } from "../../config/manifest.ts";
import { configIn, memberDirectories } from "../../config/member-folders.ts";
import { toPosix } from "../../paths/posix.ts";
import { DEFAULT_COMMAND } from "../../report/invocation.ts";
import { EXIT_BAD_USAGE, type CommandInput } from "../command.ts";
import { refusedArguments } from "../preamble.ts";
import { memberNamer } from "./names.ts";
import { type Renamed, renderMember, renderRoot, runnersFor } from "./render.ts";
import { membersFrom, workspaceGlobsIn } from "./workspace.ts";
import { sourceFilesIn, topDirectoriesIn, zonesFor } from "./zones.ts";

const CONFIG_NAME = CONFIG_FORMAT.file;

const MANY_ZONES = 10;

const NEXT = [
  "add `boundaries` to say which zones may reach which",
  "turn on `colocation`, `duplication` and `maxFilesPerDirectory` once a first run is clean",
  `run \`${DEFAULT_COMMAND}\` to see what it finds`,
];

interface Member {
  readonly name: string;
  readonly path: string;
  readonly directory: string;
  readonly files: readonly string[];
  readonly zones: ReturnType<typeof zonesFor>;
  readonly allow: readonly string[];
}

const named = (values: readonly string[]): string => values.join(" · ");

const put = (path: string, source: string): void => {
  writeFileSync(path, source, "utf8");
};

type Naming = (directory: string) => string;

const membersByPackage = (directories: readonly string[], nameOf: Naming): ReadonlyMap<string, string> =>
  new Map(
    directories.flatMap((directory) => {
      const manifest = manifestIn(directory);
      return manifest === null || manifest.name === null ? [] : [[manifest.name, nameOf(directory)] as const];
    }),
  );

const reachedBy = (directory: string, own: string, known: ReadonlyMap<string, string>): readonly string[] => {
  const manifest = manifestIn(directory);
  if (manifest === null) return [];

  const reached = new Set(
    manifest.dependencies.flatMap((dependency) => {
      const member = known.get(dependency);
      return member === undefined || member === own ? [] : [member];
    }),
  );

  return [...reached].sort();
};

const outermostWithout = (members: readonly string[], file: string, from = 0): string => {
  const end = file.indexOf("/", from);
  const folder = end === -1 ? file : file.slice(0, end);
  const holdsMember = members.some((member) => member.startsWith(`${folder}/`));
  return holdsMember ? outermostWithout(members, file, end + 1) : folder;
};

const folderOf = (place: string, directory: string): string => toPosix(relative(place, directory));

const foldersFrom = (place: string, directories: readonly string[]): readonly string[] =>
  directories.map((directory) => `${folderOf(place, directory)}/`);

const ownFilesIn = (place: string, packages: readonly string[]): readonly string[] => {
  const folders = foldersFrom(place, packages);
  return sourceFilesIn(place).filter((file) => !folders.some((folder) => file.startsWith(folder)));
};

const uncoveredIn = (cwd: string, directories: readonly string[]): readonly string[] => {
  const folders = foldersFrom(cwd, directories);
  const loose = new Set(ownFilesIn(cwd, directories).map((file) => outermostWithout(folders, file)));

  return [...loose].sort();
};

interface Caveats {
  readonly cwd: string;
  readonly renamed: readonly Renamed[];
  readonly uncovered: readonly string[];
  readonly bare: readonly Member[];
  readonly crowded: readonly Member[];
}

const caveats = ({ cwd, renamed, uncovered, bare, crowded }: Caveats, write: (line: string) => void): void => {
  if (renamed.length > 0) {
    write("");
    write(`renamed   ${named(renamed.map(({ folder, name }) => `${folder} as ${name}`))}`);
    write("          each shares its folder name with another package, so `memberNames` in the");
    write("          root config tells them apart");
  }

  if (uncovered.length > 0) {
    write("");
    write(`no zone   ${named(uncovered)}`);
    write("          source no member claims; give it zones in the root config, or it fails as");
    write("          unclassified and your linters never see it");
  }

  if (bare.length > 0) {
    write("");
    write(`no source ${named(bare.map((member) => relative(cwd, member.directory)))}`);
    write("          their zones match nothing until those hold code, or narrow `members`");
  }

  for (const member of crowded) {
    write("");
    write(`crowded   ${member.name} got ${member.zones.length} zones, one per folder`);
    write("          consider merging any two you would never write a rule between");
  }
};

export function runInit({ cwd, argv, write }: CommandInput): number {
  if (refusedArguments(argv, "init", write)) return EXIT_BAD_USAGE;

  const existing = configIn(cwd);
  if (existing !== null) {
    write(`${relative(cwd, existing)} already exists, so nothing was written`);
    return EXIT_BAD_USAGE;
  }

  const globs = membersFrom(cwd, workspaceGlobsIn(cwd));
  const directories = globs.length === 0 ? [] : memberDirectories(cwd, globs);
  const federated = directories.length > 0;

  const nameIn = memberNamer(directories.map((directory) => folderOf(cwd, directory)));
  const nameOf: Naming = (directory) => nameIn(folderOf(cwd, directory));
  const known = membersByPackage(directories, nameOf);
  const renamed = directories
    .filter((directory) => nameOf(directory) !== basename(directory))
    .map((directory) => ({ folder: folderOf(cwd, directory), name: nameOf(directory) }));

  const kept = directories.flatMap((directory) => configIn(directory) ?? []);
  const members: readonly Member[] = directories
    .filter((directory) => configIn(directory) === null)
    .map((directory) => {
      const files = ownFilesIn(directory, directories);
      const name = nameOf(directory);
      return {
        name,
        directory,
        files,
        path: join(directory, CONFIG_NAME),
        zones: zonesFor(directory, files),
        allow: reachedBy(directory, name, known),
      };
    });

  const zones = federated ? [] : zonesFor(cwd, sourceFilesIn(cwd));
  const scoped = topDirectoriesIn(federated ? globs : zones.flatMap((zone) => zone.patterns));
  const runners = runnersFor(manifestIn(cwd)?.dependencies ?? [], scoped);
  const uncovered = federated ? uncoveredIn(cwd, directories) : [];

  put(join(cwd, CONFIG_NAME), renderRoot({ members: federated ? globs : [], renamed, zones, runners }));
  for (const member of members) put(member.path, renderMember(member.zones, member.allow));

  write(`wrote ${CONFIG_NAME}`);
  for (const member of members) write(`wrote ${relative(cwd, member.path)}`);
  for (const path of kept) write(`kept  ${relative(cwd, path)}, already there`);
  write("");

  write(federated ? `members   ${named(globs)}` : `zones     ${named(zones.map((zone) => zone.name))}`);
  const wired = runners.length === 0 ? "none, no linter in package.json" : named(runners.map(({ use }) => use));
  const over = runners.length === 0 || scoped.length === 0 ? "" : `, over ${named(scoped)} only`;
  write(`runners   ${wired}${over}`);

  caveats(
    {
      cwd,
      renamed,
      uncovered,
      bare: members.filter((member) => member.files.length === 0),
      crowded: members.filter((member) => member.zones.length > MANY_ZONES),
    },
    write,
  );

  write("");
  write(`next      ${NEXT.join("\n          ")}`);
  return 0;
}
