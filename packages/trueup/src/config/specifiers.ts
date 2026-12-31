import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

type Resolve = (specifier: string, context: unknown) => unknown;

const AS_EMITTED: Readonly<Record<string, string>> = {
  ".js": ".ts",
  ".mjs": ".mts",
  ".cjs": ".cts",
};

/** The TypeScript file that an import of its compiled name falls back to. */
export const sourceFor = (specifier: string): string | null => {
  const emitted = Object.keys(AS_EMITTED).find((extension) => specifier.endsWith(extension));
  if (emitted === undefined) return null;

  return `${specifier.slice(0, -emitted.length)}${AS_EMITTED[emitted]}`;
};

const typed = (resolved: unknown): unknown => {
  if (process.features.typescript === false) return resolved;
  if (typeof resolved !== "object" || resolved === null) return resolved;

  const { url, format } = resolved as { url?: unknown; format?: unknown };
  if (format !== null && format !== undefined) return resolved;
  if (typeof url !== "string" || !url.endsWith(".ts")) return resolved;

  return { ...resolved, format: "module-typescript" };
};

const attempt = (specifier: string, context: unknown, next: Resolve): unknown => {
  try {
    return next(specifier, context);
  } catch {
    return null;
  }
};

let allowed = false;

const allowEmittedSpecifiers = (): void => {
  if (allowed) return;
  allowed = true;

  registerHooks({
    resolve: (specifier, context, next) => {
      const direct = attempt(specifier, context, next as Resolve);
      if (direct !== null) return typed(direct) as ReturnType<typeof next>;

      const source = sourceFor(specifier);
      const found = source === null ? null : attempt(source, context, next as Resolve);
      if (found !== null) return typed(found) as ReturnType<typeof next>;

      return typed(next(specifier, context)) as ReturnType<typeof next>;
    },
  });
};

export const messageOf = (failure: unknown): string =>
  failure instanceof Error ? failure.message : String(failure);

export const importedFrom = async (path: string): Promise<unknown> => {
  allowEmittedSpecifiers();
  try {
    return await import(pathToFileURL(path).href);
  } catch (failure) {
    throw new Error(`${path} could not be read: ${messageOf(failure)}`, { cause: failure });
  }
};

export interface Settled<Value> {
  readonly values: readonly Value[];
  readonly refusals: readonly string[];
}

export const settled = async <Value>(work: readonly Promise<Value>[]): Promise<Settled<Value>> => {
  const outcomes = await Promise.allSettled(work);
  return {
    values: outcomes.filter((outcome) => outcome.status === "fulfilled").map((outcome) => outcome.value),
    refusals: outcomes.filter((outcome) => outcome.status === "rejected").map((outcome) => messageOf(outcome.reason)),
  };
};
