import { readFileSync } from "node:fs";
import { join } from "node:path";
import { objectOf } from "../tool-output.ts";

// the local file wins over the shared one, so one line in it switches every hook off
const NAMES = ["settings.json", "settings.local.json"];

export const hookSettingsIn = (directory: string): readonly string[] =>
  NAMES.map((name) => join(directory, ".claude", name));

const settingsAt = (path: string): Record<string, unknown> => {
  try {
    return objectOf(JSON.parse(readFileSync(path, "utf8"))) ?? {};
  } catch {
    return {};
  }
};

// Claude Code writes here itself when the user allows a command for good, so the rest of the file says nothing
export const hooksSaidAt = (path: string): string => {
  const { hooks = {}, disableAllHooks = false } = settingsAt(path);
  return JSON.stringify([hooks, disableAllHooks]);
};
