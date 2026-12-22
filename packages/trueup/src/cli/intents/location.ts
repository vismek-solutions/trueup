import { createRequire } from "node:module";
import { dirname, join } from "node:path";

export const INTENTS_PACKAGE = "@vismek-solutions/trueup-intents";

const isMissing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "MODULE_NOT_FOUND";

export const intentsModule = (file: string, cwd: string): string | undefined => {
  if (file.endsWith(".ts")) return join(dirname(file), "..", "..", "..", "..", "intents", "src", "index.ts");

  try {
    return createRequire(join(cwd, "package.json")).resolve(INTENTS_PACKAGE);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
};
