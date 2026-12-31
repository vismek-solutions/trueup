import { rmSync, writeFileSync } from "node:fs";

export interface NewFile {
  readonly to: string;
  readonly text: string;
}

const isTaken = (failure: unknown): boolean => (failure as NodeJS.ErrnoException).code === "EEXIST";

/** Writes every file, or leaves none of them behind and throws. Never replaces a file. */
export const writeAllOrNone = (files: readonly NewFile[]): void => {
  const begun: string[] = [];

  try {
    for (const { to, text } of files) {
      begun.push(to);
      writeFileSync(to, text, { encoding: "utf8", flag: "wx" });
    }
  } catch (failure) {
    const own = isTaken(failure) ? begun.slice(0, -1) : begun;
    for (const path of own) rmSync(path, { force: true });
    throw failure;
  }
};
