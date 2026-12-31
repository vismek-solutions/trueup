import { baselinePathIn, readBaseline } from "../../adapters/baseline-file.ts";
import { loadConfig, type LoadedConfig } from "../../config/load.ts";
import type { Root } from "../../config/roots.ts";
import { messageOf } from "../../config/specifiers.ts";
import { unreadNotice } from "../../guard/unread.ts";
import type { Baseline } from "../../ports/baseline.ts";
import { shadowedNotice } from "../preamble.ts";

export interface Rules extends LoadedConfig {
  readonly baseline: Baseline;
}

const baselineFor = (loaded: LoadedConfig): Rules | string => {
  try {
    return { ...loaded, baseline: readBaseline(baselinePathIn(loaded.root)) };
  } catch (failure) {
    return unreadNotice({ file: "the baseline", reason: messageOf(failure) });
  }
};

const readFrom = async (root: Root): Promise<Rules | string> => {
  try {
    return baselineFor(await loadConfig(root.path));
  } catch (failure) {
    const file = root.rules === null ? "the root rulebook" : "a rulebook";
    return unreadNotice({ file, reason: messageOf(failure) });
  }
};

export interface RulesFor {
  readonly rules: Rules | null;
  readonly notice: string | null;
}

/** The rules an edit of `target` is held against, and what to say when they or the edit are not in force. */
export const rulesFor = async (root: Root | null, target: string | null): Promise<RulesFor> => {
  if (root === null) return { rules: null, notice: null };

  const read = await readFrom(root);
  const shadowed = target === null ? null : shadowedNotice(root.root, target);
  if (typeof read !== "string") return { rules: read, notice: shadowed };

  return { rules: null, notice: shadowed === null ? read : `${read}\n\n${shadowed}` };
};
