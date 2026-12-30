import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { crowdingAt, placementOf } from "../../main.ts";
import type { Opened } from "../preamble.ts";

export type FullDirectory = NonNullable<ReturnType<typeof crowdingAt>> & {
  readonly takesSubdirectory: boolean;
};

export const fullDirectoryFor = ({ config, root, project }: Opened, path: string): FullDirectory | null => {
  const { zones, boundaries, maxFilesPerDirectory, directoryLimits } = config;
  const crowding = crowdingAt({ project, path, isWritten: existsSync, maxFilesPerDirectory, directoryLimits });
  if (crowding === null) return null;

  const zoneAt = (at: string): string | null => placementOf({ root, path: at, zones, boundaries }).zone;
  const deeper = join(dirname(path), "deeper", basename(path));
  return { ...crowding, takesSubdirectory: zoneAt(deeper) === zoneAt(path) };
};
