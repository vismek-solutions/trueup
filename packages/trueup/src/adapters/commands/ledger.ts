import { createHash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FileStates } from "../../ports/protection.ts";
import { hooksSaidAt } from "./hook-settings.ts";

export interface WatchedRoot {
  readonly root: string;
  readonly members: readonly string[];
  readonly protect: readonly string[];
  readonly except: readonly string[];
  readonly ruleFiles: readonly string[];
}

export interface Watched {
  readonly roots: readonly WatchedRoot[];
  readonly folders: readonly string[];
  readonly settings: readonly string[];
}

/** What stood in the project at one moment. Notes of an older version name no branch. */
export interface Snapshot {
  readonly states: FileStates;
  readonly branch?: string | null | undefined;
}

export interface Ledger extends Snapshot {
  readonly watched: Watched;
  readonly unseen: "command" | "background" | null;
}

const digestOf = (content: string | Buffer): string => createHash("sha256").update(content).digest("hex");

const ledgerAt = (session: string): string => join(tmpdir(), `trueup-${digestOf(session)}.json`);

export const readLedger = (session: string): Ledger | null => {
  try {
    return JSON.parse(readFileSync(ledgerAt(session), "utf8"));
  } catch {
    return null;
  }
};

export const writeLedger = (session: string, ledger: Ledger): void => {
  const path = ledgerAt(session);
  const draft = `${path}.${process.pid}`;
  try {
    writeFileSync(draft, JSON.stringify(ledger), { mode: 0o600 });
    renameSync(draft, path);
  } catch {
    // without a ledger the answer after the command says that nothing could be compared
  }
};

const MISSING = new Set(["ENOENT", "ENOTDIR"]);

const stateAt = (path: string): string | null => {
  try {
    return digestOf(readFileSync(path));
  } catch (failure) {
    return MISSING.has((failure as NodeJS.ErrnoException).code ?? "") ? null : "unreadable";
  }
};

export const hookStatesAt = (paths: readonly string[]): FileStates =>
  Object.fromEntries(paths.map((path) => [path, digestOf(hooksSaidAt(path))]));

export const statesAt = (paths: readonly string[]): FileStates =>
  Object.fromEntries(
    paths.flatMap((path) => {
      const state = stateAt(path);
      return state === null ? [] : [[path, state]];
    }),
  );
