import picomatch from "picomatch";
import type { Protection, ProtectionRule } from "../ports/protection.ts";
import type { TextSettings } from "../text/claims.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { named } from "./keys.ts";
import type { ArchitectureConfig } from "./model.ts";

interface PatternList {
  readonly at: string;
  readonly patterns: readonly string[];
  readonly effect: string;
  readonly allowedAlone: boolean;
}

const HOLDS_THE_REST =
  "would hold every other file. To leave a file open to an agent, name it under `except` without the mark.";

const OPENS_THE_REST =
  "would open every other file to an agent. Name the files an agent may edit, without the mark.";

const JOINS_THE_REST =
  "would put every other file into this zone. To leave files out, name them in a zone above this one.";

const READS_THE_REST =
  "would read every other file. To leave a folder out, put the mark in front of a group, as in `docs/!(drafts)/**/*.md`.";

const protectLists = (protect: Protection): readonly PatternList[] => {
  if (Array.isArray(protect)) {
    return [{ at: "protect", patterns: protect, effect: HOLDS_THE_REST, allowedAlone: false }];
  }

  const { paths = [], except = [] } = protect as ProtectionRule;
  return [
    { at: "protect.paths", patterns: paths, effect: HOLDS_THE_REST, allowedAlone: false },
    { at: "protect.except", patterns: except, effect: OPENS_THE_REST, allowedAlone: false },
  ];
};

const zoneLists = (zones: readonly ZoneDefinition[]): readonly PatternList[] =>
  zones.map(({ name, patterns }) => ({
    at: `the zone ${named([name])}`,
    patterns,
    effect: JOINS_THE_REST,
    allowedAlone: true,
  }));

const textLists = ({ files, strings = [] }: TextSettings): readonly PatternList[] => [
  { at: "text.files", patterns: files, effect: READS_THE_REST, allowedAlone: true },
  { at: "text.strings", patterns: strings, effect: READS_THE_REST, allowedAlone: true },
];

const listsIn = ({ protect, zones, text }: ArchitectureConfig): readonly PatternList[] => [
  ...protectLists(protect ?? []),
  ...zoneLists(zones ?? []),
  ...(text === undefined ? [] : textLists(text)),
];

export const negatedIn = (config: ArchitectureConfig): readonly string[] =>
  listsIn(config).flatMap(({ at, patterns, effect, allowedAlone }) => {
    if (allowedAlone && patterns.length === 1) return [];

    const negated = patterns.filter((pattern) => picomatch.scan(pattern).negated);
    if (negated.length === 0) return [];
    return [`lists ${named(negated)} in ${at}. The exclamation mark turns a pattern around, so it ${effect}`];
  });
