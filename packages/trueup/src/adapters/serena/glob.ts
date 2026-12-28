const WILDCARDS = new Map([
  ["/**/", "(?:/|/.*/)"],
  ["**/", ".*/"],
  ["**", ".*"],
  ["*", "[^/]*"],
  ["?", "[^/]"],
]);

const AT_ANY_DEPTH = "**/";

const TOKEN = /\/\*\*\/|\*\*\/|\*\*|[*?]|\[(!?)(\][^\]]*|[^\]]+)\]|[.+^${}()|[\]]/g;

const translated = (glob: string): string =>
  glob.replaceAll(TOKEN, (token: string, negated: string | undefined, letters: string | undefined) => {
    if (letters !== undefined) return `[${negated ? "^" : ""}${letters.replaceAll(/[\]^]/g, "\\$&")}]`;
    return WILDCARDS.get(token) ?? `\\${token}`;
  });

const expressionOf = (glob: string): RegExp => {
  const anywhere = glob.startsWith(AT_ANY_DEPTH);
  const rest = translated(anywhere ? glob.slice(AT_ANY_DEPTH.length) : glob);
  return new RegExp(`^${anywhere ? "(?:.*/)?" : ""}${rest}$`, "s");
};

const spelledOut = (glob: string): readonly string[] => {
  const [group, choices] = /\{([^{}]*)\}/.exec(glob) ?? [];
  if (group === undefined || choices === undefined) return [glob];
  return choices.split(",").flatMap((choice) => spelledOut(glob.replace(group, () => choice)));
};

// two stars reach past a slash wherever they stand, and an exclamation mark excludes nothing
export const serenaGlob = (glob: string): ((path: string) => boolean) => {
  const expressions = spelledOut(glob.replaceAll("\\", "/")).map(expressionOf);
  return (path) => expressions.some((expression) => expression.test(path));
};
