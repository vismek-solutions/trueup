import picomatch from "picomatch";
import type { Protection, ProtectionRule } from "../ports/protection.ts";
import { named } from "./keys.ts";

interface PatternList {
  readonly at: string;
  readonly patterns: readonly string[];
  readonly effect: string;
}

const HOLDS_THE_REST =
  "would hold every other file. To leave a file open to an agent, name it under `except` without the mark.";

const OPENS_THE_REST =
  "would open every other file to an agent. Name the files an agent may edit, without the mark.";

const listsIn = (protect: Protection): readonly PatternList[] => {
  if (Array.isArray(protect)) return [{ at: "protect", patterns: protect, effect: HOLDS_THE_REST }];

  const { paths = [], except = [] } = protect as ProtectionRule;
  return [
    { at: "protect.paths", patterns: paths, effect: HOLDS_THE_REST },
    { at: "protect.except", patterns: except, effect: OPENS_THE_REST },
  ];
};

export const negatedIn = (protect: Protection): readonly string[] =>
  listsIn(protect).flatMap(({ at, patterns, effect }) => {
    const negated = patterns.filter((pattern) => picomatch.scan(pattern).negated);
    if (negated.length === 0) return [];
    return [`lists ${named(negated)} in ${at}. The exclamation mark turns a pattern around, so it ${effect}`];
  });
