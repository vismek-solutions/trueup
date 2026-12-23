import type { Claim, Intent, Term } from "../intent/model.ts";
import { tagOf } from "./tags.ts";
import { termsIn } from "./terms.ts";

export interface Promises {
  readonly intents: readonly Intent[];
  readonly terms: readonly Term[];
  // a file is listed once for each time it names the claim
  readonly namedIn: ReadonlyMap<string, readonly string[]>;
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

export const comparePromises = (
  before: Promises,
  now: Promises,
  changedFiles: readonly string[],
): Compared => {
  const versions = { before, now };
  const settings = changedFiles.filter((file) => VITEST_SETTINGS.test(file));
  return {
    differences: [
      ...goalDifferences(versions),
      ...claimDifferences(versions),
      ...wordDifferences(versions),
      ...settings.map((subject) => ({ subject, says: "the Vitest settings are not the same" })),
    ],
    added: additions(versions),
  };
};
