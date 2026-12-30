import { posix } from "node:path";
import type { Claim, Intent, Term } from "@vismek-solutions/trueup-schema";
import { covering } from "./changes.ts";
import { tagOf } from "./tags.ts";
import { termsIn } from "./terms.ts";

export interface Place {
  readonly file: string;
  readonly line: number;
  readonly code: string;
}

export interface Promises {
  readonly intents: readonly Intent[];
  readonly terms: readonly Term[];
  // a line that names a claim twice is listed twice
  readonly namedIn: ReadonlyMap<string, readonly Place[]>;
}

export interface ChangedFile {
  readonly file: string;
  readonly was: string | null;
  readonly now: string | null;
}

export interface ProjectFiles {
  readonly changed: ReadonlySet<string>;
  readonly changedSettings: readonly ChangedFile[];
  readonly present: readonly string[];
}

// scripts read these names and fields, so a changed or removed one needs a new format version
export type Difference =
  | Readonly<{ kind: "reworded"; intent: string; claim: string; was: string; now: string; testsUnchanged: boolean }>
  | Readonly<{ kind: "check-changed"; intent: string; claim: string; was: string; now: string }>
  | Readonly<{ kind: "removed"; intent: string; claim: string; was: string }>
  | Readonly<{ kind: "fewer-tests"; intent: string; claim: string; was: number; now: number }>
  | Readonly<{ kind: "goal-changed"; intent: string; was: string; now: string }>
  | Readonly<{ kind: "covers-less"; intent: string; was: readonly string[]; now: readonly string[] }>
  | Readonly<{ kind: "word-changed"; word: string; was: string | null; now: string | null }>
  | Readonly<{ kind: "settings-changed" } & ChangedFile>;

export type Addition =
  | Readonly<{ kind: "new-intent"; intent: string; says: string }>
  | Readonly<{ kind: "new-claim"; intent: string; claim: string; says: string }>;

export interface Compared {
  readonly differences: readonly Difference[];
  readonly added: readonly Addition[];
}

interface Versions {
  readonly before: Promises;
  readonly now: Promises;
}

interface Promised extends Omit<Claim, "id"> {
  readonly intent: string;
  readonly claim: string;
}

export const testCountOf = ({ namedIn }: Promises, tag: string): number => namedIn.get(tag)?.length ?? 0;

const claimsIn = ({ intents }: Promises): ReadonlyMap<string, Promised> =>
  new Map(
    intents.flatMap(({ id: intent, claims }) =>
      claims.map(({ id: claim, ...promised }) => [tagOf(intent, claim), { intent, claim, ...promised }] as const),
    ),
  );

const goalsIn = ({ intents }: Promises): ReadonlyMap<string, string> =>
  new Map(intents.map(({ id, goal }) => [id, goal]));

const differing = <Found extends { readonly was: unknown; readonly now: unknown }>(found: Found): readonly Found[] =>
  found.was === found.now ? [] : [found];

const keptItsTests = ({ before, now }: Versions, tag: string, changed: ReadonlySet<string>): boolean => {
  const places = [before, now].flatMap(({ namedIn }) => namedIn.get(tag) ?? []);
  return places.length > 0 && !places.some(({ file }) => changed.has(file));
};

const claimDifferences = (versions: Versions, changed: ReadonlySet<string>): readonly Difference[] => {
  const { before, now } = versions;
  const claims = claimsIn(now);
  return [...claimsIn(before)].flatMap(([tag, { intent, claim, says, check }]): readonly Difference[] => {
    const still = claims.get(tag);
    if (still === undefined) return [{ kind: "removed", intent, claim, was: says }];

    const had = testCountOf(before, tag);
    const has = testCountOf(now, tag);
    const testsUnchanged = keptItsTests(versions, tag, changed);
    return [
      ...differing({ kind: "reworded" as const, intent, claim, was: says, now: still.says, testsUnchanged }),
      ...differing({ kind: "check-changed" as const, intent, claim, was: check, now: still.check }),
      ...(has < had ? [{ kind: "fewer-tests" as const, intent, claim, was: had, now: has }] : []),
    ];
  });
};

const goalDifferences = ({ before, now }: Versions): readonly Difference[] => {
  const goals = goalsIn(now);
  return [...goalsIn(before)].flatMap(([intent, was]) =>
    differing({ kind: "goal-changed" as const, intent, was, now: goals.get(intent) ?? was }),
  );
};

const newFileBeside = (file: string): string => posix.join(posix.dirname(file), `another-${posix.basename(file)}`);

const coverDifferences = ({ before, now }: Versions, present: readonly string[]): readonly Difference[] => {
  const files = [...present, ...present.map(newFileBeside)];
  const coveredNow = new Map(now.intents.map(({ id, covers }) => [id, covers]));

  return before.intents.flatMap(({ id, covers }) => {
    const still = coveredNow.get(id) ?? covers;
    const held = covering(covers);
    const holds = covering(still);
    const coversLess = files.some((file) => held(file) && !holds(file));
    return coversLess ? [{ kind: "covers-less" as const, intent: id, was: covers, now: still }] : [];
  });
};

export const sentencesIn = ({ intents }: Promises): readonly string[] =>
  intents.flatMap(({ goal, claims }) => [goal, ...claims.map(({ says }) => says)]);

export const wordsIn = (sentences: readonly string[], terms: readonly Term[]): readonly string[] =>
  sentences.flatMap((sentence) => termsIn(sentence, terms)).map(({ name }) => name);

const meaningsIn = ({ terms }: Promises): ReadonlyMap<string, string> =>
  new Map(terms.map(({ name, means }) => [name, means]));

const wordDifferences = ({ before, now }: Versions): readonly Difference[] => {
  const promised = sentencesIn(before);
  const used = new Set([...wordsIn(promised, before.terms), ...wordsIn(promised, now.terms)]);
  const had = meaningsIn(before);
  const has = meaningsIn(now);

  return [...used].flatMap((word) =>
    differing({ kind: "word-changed" as const, word, was: had.get(word) ?? null, now: has.get(word) ?? null }),
  );
};

const settingsDifferences = ({ before }: Versions, changed: readonly ChangedFile[]): readonly Difference[] => {
  if (claimsIn(before).size === 0) return [];
  return changed.map((settings) => ({ kind: "settings-changed", ...settings }));
};

const additions = ({ before, now }: Versions): readonly Addition[] => {
  const goals = goalsIn(before);
  const claims = claimsIn(before);
  return [
    ...[...goalsIn(now)]
      .filter(([intent]) => !goals.has(intent))
      .map(([intent, says]) => ({ kind: "new-intent" as const, intent, says })),
    ...[...claimsIn(now)]
      .filter(([tag]) => !claims.has(tag))
      .map(([, { intent, claim, says }]) => ({ kind: "new-claim" as const, intent, claim, says })),
  ];
};

export const comparePromises = (before: Promises, now: Promises, files: ProjectFiles): Compared => {
  const versions = { before, now };
  return {
    differences: [
      ...goalDifferences(versions),
      ...coverDifferences(versions, files.present),
      ...claimDifferences(versions, files.changed),
      ...wordDifferences(versions),
      ...settingsDifferences(versions, files.changedSettings),
    ],
    added: additions(versions),
  };
};
