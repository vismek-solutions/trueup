import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export type CheckoutKind = "repository" | "worktree" | "submodule";

const LINK = /^gitdir: (.+)$/m;

export const checkoutAt = (directory: string): CheckoutKind | null => {
  const entry = join(directory, ".git");
  const found = statSync(entry, { throwIfNoEntry: false });
  if (found === undefined) return null;
  if (!found.isFile()) return "repository";

  const linked = LINK.exec(readFileSync(entry, "utf8"))?.[1];
  if (linked === undefined) return "repository";

  // git keeps a file of this name for a worktree alone, since only a worktree shares its history
  return existsSync(join(resolve(directory, linked), "commondir")) ? "worktree" : "submodule";
};
