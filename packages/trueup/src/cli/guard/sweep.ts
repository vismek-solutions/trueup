import { type Sweep, verdictFor } from "../../adapters/claude-code-hook.ts";
import { sourceOrNull } from "../../adapters/node-files.ts";
import { baseOf, protectionUnder, rootsFrom, type Start } from "./asked.ts";
import { statesOf, watchedFrom } from "./watched.ts";

export const sweepAnswer = async (start: Start, sweep: Sweep): Promise<string | null> => {
  const base = await baseOf(start, await rootsFrom(start));
  if (base === null) return null;

  const paths = Object.keys(statesOf(await watchedFrom(start))).filter((path) => {
    const text = sourceOrNull(path);
    return text !== null && sweep.reaches({ root: base.root, path, text });
  });

  const { mode, host, sparing } = sweep;
  const { verdict, reasons } = protectionUnder(base, { start, paths, mode, written: false });
  return verdict === "allow" ? null : verdictFor({ verdict, reasons: [...reasons, sparing] }, { host });
};
