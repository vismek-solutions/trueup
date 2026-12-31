import picomatch from "picomatch";
import type { IsolationRule } from "../claims/isolation/siblings.ts";
import type { Protection, ProtectionRule } from "../ports/protection.ts";
import type { TextSettings } from "../text/claims.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import { named } from "./keys.ts";
import type { ReadConfig } from "./model.ts";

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

const SHARES_THE_REST =
  "would share every other sibling directory. To leave one out, put the mark in front of round brackets, as in `_!(private)`.";

const REACHES_THE_REST =
  "would allow every other shared directory. To leave one out, put the mark in front of round brackets, as in `_!(private)`.";

const SEATS_THE_REST =
  "would let every other file sit beside the siblings. To leave one out, put the mark in front of round brackets, as in `src/routes/!(util).ts`.";

const SPARES_THE_REST =
  "would leave every other file out of the count. To count part of a folder, put the mark in front of round brackets, as in `generated/!(api)/**`.";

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

const isolateLists = ({ siblings, except = [], wiring = [] }: IsolationRule): readonly PatternList[] => {
  const rule = `the isolate rule for ${named([siblings])}`;
  const shares = except.map((exception) => (typeof exception === "string" ? exception : exception.shared));
  const reaches = except.filter((exception) => typeof exception !== "string");

  return [
    { at: `the except list of ${rule}`, patterns: shares, effect: SHARES_THE_REST, allowedAlone: true },
    ...reaches.map(({ shared, allow }) => ({
      at: `the allow list of ${named([shared])}, in ${rule}`,
      patterns: allow,
      effect: REACHES_THE_REST,
      allowedAlone: true,
    })),
    { at: `the wiring list of ${rule}`, patterns: wiring, effect: SEATS_THE_REST, allowedAlone: true },
  ];
};

const listsIn = (config: ReadConfig): readonly PatternList[] => [
  ...protectLists(config.protect ?? []),
  ...zoneLists(config.zones ?? []),
  ...(config.isolate ?? []).flatMap(isolateLists),
  ...(config.text === undefined ? [] : textLists(config.text)),
  { at: "assets", patterns: config.assets ?? [], effect: READS_THE_REST, allowedAlone: true },
  { at: "reviewable.except", patterns: config.reviewable?.except ?? [], effect: SPARES_THE_REST, allowedAlone: true },
];

const negatedIn = (config: ReadConfig): readonly string[] =>
  listsIn(config).flatMap(({ at, patterns, effect, allowedAlone }) => {
    if (allowedAlone && patterns.length === 1) return [];

    const negated = patterns.filter((pattern) => picomatch.scan(pattern).negated);
    if (negated.length === 0) return [];
    return [`lists ${named(negated)} in ${at}. The exclamation mark turns a pattern around, so it ${effect}`];
  });

export const assertNoneNegated = (path: string, config: ReadConfig): void => {
  const negated = negatedIn(config);
  if (negated.length > 0) throw new Error(negated.map((said) => `${path} ${said}`).join("\n"));
};
