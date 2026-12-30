import { without } from "./changes.ts";
import type { Place, Promises } from "./compare.ts";
import { tagOf, technicalTagOf } from "./tags.ts";

// scripts read every name and field here except code, so a changed or removed one needs a new format version
export type NewTests =
  | Readonly<{ kind: "for-claim"; intent: string; claim: string; places: readonly Place[] }>
  | Readonly<{ kind: "technical"; intent: string; places: readonly Place[] }>;

const codeOf = ({ code }: Place): string => code;

export const newTestsIn = (before: Promises, now: Promises): readonly NewTests[] => {
  const promised = new Set(before.intents.flatMap(({ id, claims }) => claims.map((claim) => tagOf(id, claim.id))));
  const placesOf = (tag: string): readonly Place[] =>
    without(now.namedIn.get(tag) ?? [], before.namedIn.get(tag) ?? [], codeOf);

  return now.intents
    .flatMap(({ id: intent, claims }): readonly NewTests[] => [
      ...claims
        .map(({ id: claim }) => ({ claim, tag: tagOf(intent, claim) }))
        .filter(({ tag }) => promised.has(tag))
        .map(({ claim, tag }) => ({ kind: "for-claim" as const, intent, claim, places: placesOf(tag) })),
      { kind: "technical", intent, places: placesOf(technicalTagOf(intent)) },
    ])
    .filter(({ places }) => places.length > 0);
};
