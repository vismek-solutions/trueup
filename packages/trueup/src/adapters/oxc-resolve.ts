import { dirname, extname, join, resolve } from "node:path";
import { type NapiResolveOptions, ResolverFactory } from "oxc-resolver";
import type { Resolution, ResolveSpecifier } from "../ports/resolve.ts";

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json"];

const COMPILED_FROM: Record<string, string[]> = {
  ".js": [".ts", ".tsx", ".js", ".jsx"],
  ".mjs": [".mts", ".mjs"],
  ".cjs": [".cts", ".cjs"],
};

const OPTIONS = {
  tsconfig: "auto",
  builtinModules: true,
  extensions: SOURCE_EXTENSIONS,
  conditionNames: ["import", "module", "node", "default"],
  mainFields: ["module", "main"],
  extensionAlias: COMPILED_FROM,
} satisfies NapiResolveOptions;

type ResolvedFile = ReturnType<ResolverFactory["resolveFileSync"]>;

const resolutionOf = (result: ResolvedFile, specifier: string): Resolution => {
  if (result.builtin !== undefined) return { kind: "builtin", name: specifier };
  if (result.path !== undefined) return { kind: "path", path: result.path };
  return { kind: "unresolved", reason: result.error ?? "not resolved" };
};

export interface ResolverOptions {
  readonly externals?: readonly string[] | undefined;
  readonly proposed?: Iterable<string> | undefined;
}

const OWN_FILE = /^[./]/;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;

const suppliedBy = (patterns: readonly string[]): ((specifier: string) => boolean) => {
  if (patterns.length === 0) return () => false;

  const alternatives = patterns
    .map((pattern) => pattern.replace(SPECIAL, (char) => (char === "*" ? ".*" : `\\${char}`)))
    .join("|");
  const expression = new RegExp(`^(?:${alternatives})$`);

  return (specifier) => !OWN_FILE.test(specifier) && expression.test(specifier);
};

const filesNamedBy = (path: string): string[] => {
  const written = extname(path);
  const sources = COMPILED_FROM[written];
  if (sources !== undefined) return sources.map((source) => `${path.slice(0, -written.length)}${source}`);

  const beside = SOURCE_EXTENSIONS.map((extension) => `${path}${extension}`);
  const inside = SOURCE_EXTENSIONS.map((extension) => join(path, `index${extension}`));
  return [path, ...beside, ...inside];
};

type LocatePath = (fromFile: string, specifier: string) => string | undefined;

const throughFolders =
  (folders: ResolverFactory): LocatePath =>
  (fromFile, specifier) => {
    if (OWN_FILE.test(specifier)) return resolve(dirname(fromFile), specifier);

    for (let cut = specifier.lastIndexOf("/"); cut > 0; cut = specifier.lastIndexOf("/", cut - 1)) {
      // without its last slash the folder of a path alias is not found
      const folder = folders.resolveFileSync(fromFile, specifier.slice(0, cut + 1)).path;
      if (folder !== undefined) return join(folder, specifier.slice(cut + 1));
    }
    return undefined;
  };

const amongProposed = (proposed: ReadonlySet<string>, factory: ResolverFactory): LocatePath => {
  if (proposed.size === 0) return () => undefined;

  const pathOf = throughFolders(factory.cloneWithOptions({ ...OPTIONS, resolveToContext: true }));
  return (fromFile, specifier) => {
    const path = pathOf(fromFile, specifier);
    return path === undefined ? undefined : filesNamedBy(path).find((file) => proposed.has(file));
  };
};

export function createResolver({ externals = [], proposed = [] }: ResolverOptions = {}): ResolveSpecifier {
  const supplied = suppliedBy(externals);
  const factory = new ResolverFactory(OPTIONS);
  const arriving = amongProposed(new Set(proposed), factory);

  const locate: ResolveSpecifier = (fromFile, specifier) => {
    const found = resolutionOf(factory.resolveFileSync(fromFile, specifier), specifier);
    if (found.kind !== "unresolved") return found;

    const path = arriving(fromFile, specifier);
    if (path !== undefined) return { kind: "path", path };
    return supplied(specifier) ? { kind: "external", name: specifier } : found;
  };

  const cache = new Map<string, Resolution>();

  return (fromFile, specifier) => {
    const key = `${dirname(fromFile)}\0${specifier}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;

    const resolution = locate(fromFile, specifier);
    cache.set(key, resolution);
    return resolution;
  };
}
