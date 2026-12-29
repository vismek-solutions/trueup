import { relative } from "node:path";
import picomatch from "picomatch";
import { toPosix } from "../../paths/posix.ts";

export const SIBLINGS_APART = "no-sibling-directory-reaches-another";

export type GroupOf = (file: string) => string | null;

export const groupReader = (root: string, pattern: string): GroupOf => {
  const expression = picomatch.makeRe(`${pattern}/**`, { dot: true, capture: true });
  const answered = new Map<string, string | null>();

  const read = (file: string): string | null => {
    const captured = expression.exec(toPosix(relative(root, file)));
    if (captured === null) return null;

    const segments = captured.slice(1, -1).filter((segment) => segment !== undefined);
    return segments.length === 0 ? null : segments.join("/");
  };

  return (file) => {
    const known = answered.get(file);
    if (known !== undefined) return known;

    const group = read(file);
    answered.set(file, group);
    return group;
  };
};

export const standingReader = (patterns: readonly string[], root: string): ((file: string) => string) => {
  const readers = patterns.map((pattern) => ({
    groupOf: groupReader(root, pattern),
    isBeside: picomatch(pattern, { dot: true }),
  }));

  return (file) =>
    JSON.stringify(readers.map(({ groupOf, isBeside }) => groupOf(file) ?? isBeside(toPosix(relative(root, file)))));
};

export const partReader = (patterns: readonly string[], root: string): ((file: string) => string) => {
  const readers = patterns.map((pattern) => ({ pattern, groupOf: groupReader(root, pattern) }));

  return (file) => {
    for (const { pattern, groupOf } of readers) {
      const group = groupOf(file);
      if (group !== null) return `${pattern}\0${group}`;
    }

    return toPosix(relative(root, file));
  };
};
