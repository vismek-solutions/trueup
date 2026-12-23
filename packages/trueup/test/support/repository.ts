import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

export const git = (root: string, ...args: string[]) => spawnSync("git", ["-C", root, ...args]);

export const wrote = (root: string, file: string, text: string): void =>
  writeFileSync(join(root, file), text, "utf8");
