import picomatch from "picomatch";
import type { Sources } from "../evidence/results.ts";

export type InScope = (file: string) => boolean;

export const covering = (patterns: readonly string[]): InScope => picomatch([...patterns], { dot: true });

export const firstChange = (then: Sources, now: Sources, inScope: InScope): string | undefined =>
  Object.keys({ ...then, ...now }).find((file) => then[file] !== now[file] && inScope(file));
