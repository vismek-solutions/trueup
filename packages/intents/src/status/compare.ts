import { posix } from "node:path";
import type { Claim, Intent, Term } from "../intent/model.ts";
import { covering } from "./changes.ts";
import { tagOf } from "./tags.ts";
import { termsIn } from "./terms.ts";

export interface Promises {
  readonly intents: readonly Intent[];
  readonly terms: readonly Term[];
  // a file is listed once for each time it names the claim
  readonly namedIn: ReadonlyMap<string, readonly string[]>;
}

export interface ProjectFiles {
  readonly changed: readonly string[];
  readonly present: readonly string[];
}

export interface Difference {
  readonly subject: string;
  readonly says: string;
  readonly was?: string;
  readonly now?: string;
}

export interface Addition {
  readonly subject: string;
  readonly says: string;
}

export interface Compared {
  readonly differences: readonly Difference[];
  readonly added: readonly Addition[];
}

interface Versions {
  readonly before: Promises;
  readonly now: Promises;
}

const VITEST_SETTINGS = /(?:^|\/)vite(?:st)?(?:\.[\w-]+)?\.config\.[^/]+$/;

const claimsIn = ({ intents }: Promises): ReadonlyMap<string, Claim> =>
  new Map(intents.flatMap(({ id, claims }) => claims.map((claim) => [tagOf(id, claim.id), claim] as const)));

const goalsIn = ({ intents }: Promises): ReadonlyMap<string, string> =>
  new Map(intents.map(({ id, goal }) => [id, goal]));

const differing = (difference: Required<Difference>): readonly Difference[] =>
  difference.was === difference.now ? [] : [difference];

const fewerTests = (subject: string, { before, now }: Versions): readonly Difference[] => {
  const had = before.namedIn.get(subject)?.length ?? 0;
  const has = now.namedIn.get(subject)?.length ?? 0;
  return has < had ? [{ subject, says: "fewer tests name this claim", was: `${had}`, now: `${has}` }] : [];
};

const claimDifferences = (versions: Versions): readonly Difference[] => {
  const claims = claimsIn(versions.now);
  return [...claimsIn(versions.before)].flatMap(([subject, was]) => {
    const now = claims.get(subject);
    if (now === undefined) return [{ subject, says: "this claim is gone", was: was.says }];
    return [
      ...differing({ subject, says: "this claim says something else", was: was.says, now: now.says }),
      ...differing({ subject, says: "this claim is checked in another way", was: was.check, now: now.check }),
      ...fewerTests(subject, versions),
    ];
  });
};

const goalDifferences = ({ before, now }: Versions): readonly Difference[] => {
  const goals = goalsIn(now);
  return [...goalsIn(before)].flatMap(([subject, was]) =>
    differing({ subject, says: "the goal says something else", was, now: goals.get(subject) ?? was }),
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
    if (!files.some((file) => held(file) && !holds(file))) return [];

    const says = "this intent covers less of the code";
    return [{ subject: id, says, was: covers.join(", "), now: still.join(", ") }];
  });
};

const meaningsIn = (claims: readonly Claim[], terms: readonly Term[]): ReadonlyMap<string, string> =>
  new Map(claims.flatMap(({ says }) => termsIn(says, terms)).map(({ name, means }) => [name, means]));

const wordDifferences = ({ before, now }: Versions): readonly Difference[] => {
  const claims = [...claimsIn(before).values()];
  const had = meaningsIn(claims, before.terms);
  const has = meaningsIn(claims, now.terms);

  return [...new Set([...had.keys(), ...has.keys()])].flatMap((word) =>
    differing({
      subject: `the word "${word}"`,
      says: "this word in a claim means something else",
      was: had.get(word) ?? "not explained",
      now: has.get(word) ?? "not explained",
    }),
  );
};

const additions = ({ before, now }: Versions): readonly Addition[] => {
  const goals = goalsIn(before);
  const claims = claimsIn(before);
  return [
    ...[...goalsIn(now)].filter(([id]) => !goals.has(id)).map(([subject, says]) => ({ subject, says })),
    ...[...claimsIn(now)].filter(([tag]) => !claims.has(tag)).map(([subject, { says }]) => ({ subject, says })),
  ];
};

export const comparePromises = (before: Promises, now: Promises, files: ProjectFiles): Compared => {
  const versions = { before, now };
  const settings = files.changed.filter((file) => VITEST_SETTINGS.test(file));
  return {
    differences: [
      ...goalDifferences(versions),
      ...coverDifferences(versions, files.present),
      ...claimDifferences(versions),
      ...wordDifferences(versions),
      ...settings.map((subject) => ({ subject, says: "the Vitest settings are not the same" })),
    ],
    added: additions(versions),
  };
};
