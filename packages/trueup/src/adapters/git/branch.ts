import { spawnSync } from "node:child_process";

const ON_NO_BRANCH = 1;

export const branchAt = (root: string): string | null => {
  const asked = spawnSync("git", ["-C", root, "symbolic-ref", "--quiet", "--short", "HEAD"], {
    encoding: "utf8",
  });
  if (asked.status === ON_NO_BRANCH) return "a commit on no branch";
  return asked.status === 0 ? asked.stdout.trim() : null;
};
