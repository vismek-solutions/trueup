import { basename, dirname, join } from "node:path";
import { directoryFindingWith, placementOf } from "../../main.ts";
import type { Opened } from "../preamble.ts";

export interface FullDirectory {
  readonly message: string;
  readonly takesSubdirectory: boolean;
}

export const fullDirectoryFor = ({ config, root, project }: Opened, path: string): FullDirectory | null => {
  const { zones, boundaries, maxFilesPerDirectory, directoryLimits } = config;
  const message = directoryFindingWith({ project, path, maxFilesPerDirectory, directoryLimits });
  if (message === null) return null;

  const zoneAt = (at: string): string | null => placementOf({ root, path: at, zones, boundaries }).zone;
  const deeper = join(dirname(path), "deeper", basename(path));
  return { message, takesSubdirectory: zoneAt(deeper) === zoneAt(path) };
};
