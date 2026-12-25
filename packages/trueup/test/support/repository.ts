import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const git = (root: string, ...args: string[]) => spawnSync("git", ["-C", root, ...args]);

export const wrote = (root: string, file: string, text: string): void => {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
};
