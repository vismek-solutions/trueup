import picomatch from "picomatch";
import type { Sources } from "../evidence/results.ts";

export type InScope = (file: string) => boolean;

export const covering = (patterns: readonly string[]): InScope => picomatch([...patterns], { dot: true });

export const firstChange = (then: Sources, now: Sources, inScope: InScope): string | undefined =>
  Object.keys({ ...then, ...now }).find((file) => then[file] !== now[file] && inScope(file));

export interface LineChange {
  readonly gone: readonly string[];
  readonly added: readonly string[];
}

const linesOf = (text: string): readonly string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const without = (lines: readonly string[], others: readonly string[]): readonly string[] => {
  const left = [...others];
  return lines.filter((line) => {
    const at = left.indexOf(line);
    if (at !== -1) left.splice(at, 1);
    return at === -1;
  });
};

export const lineChange = (then: string, now: string): LineChange => {
  const [had, has] = [linesOf(then), linesOf(now)];
  return { gone: without(had, has), added: without(has, had) };
};
