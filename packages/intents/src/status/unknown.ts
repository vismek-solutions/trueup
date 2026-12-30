import type { Results } from "../evidence/results.ts";
import type { Intent, Problem } from "../intent/model.ts";
import type { JudgedIntent } from "./model.ts";
import { isTechnicalTag, TECHNICAL, tagOf, tagsIn, technicalTagOf } from "./tags.ts";

export type FilesByName = ReadonlyMap<string, readonly string[]>;

export const reservedIn = ({ file, id, claims }: Intent): readonly Problem[] =>
  claims
    .filter((claim) => claim.id === TECHNICAL)
    .map(() => ({
      file,
      says: `claim "${TECHNICAL}": ${technicalTagOf(id)} marks a test that proves no claim, so no claim can have this id`,
      fix: "choose another id, and use it in the titles of its tests too",
    }));

const heldBy = (intents: readonly Intent[]): ReadonlySet<string> =>
  new Set(intents.flatMap(({ id, claims }) => [technicalTagOf(id), ...claims.map((claim) => tagOf(id, claim.id))]));

const refusalOf = (tag: string): Pick<Problem, "says" | "fix"> =>
  isTechnicalTag(tag)
    ? { says: "no intent has that name", fix: "correct the name of the feature or write its intent file" }
    : { says: "no intent holds that claim", fix: "correct the title or add the claim" };

export const unknownTags = (intents: readonly Intent[], results: Results): readonly Problem[] => {
  const held = heldBy(intents);
  return results.files.flatMap(({ file, tests }) =>
    tests.flatMap(({ title }) =>
      tagsIn(title)
        .filter((tag) => !held.has(tag))
        .map((tag) => {
          const { says, fix } = refusalOf(tag);
          return { file, says: `the test "${title}" names ${tag}, and ${says}`, fix: `${fix}, then run the tests again` };
        }),
    ),
  );
};

export const unheldNames = (intents: readonly Intent[], namedIn: FilesByName): FilesByName => {
  const held = heldBy(intents);
  return new Map([...namedIn].filter(([tag]) => !held.has(tag)));
};

export const halfRight = (intents: readonly JudgedIntent[], unheld: FilesByName): FilesByName => {
  const untested = intents.flatMap(({ id, claims }) =>
    claims.filter(({ status }) => status === "no test").map((claim) => ({ intent: id, claim: claim.id })),
  );
  return new Map(
    [...unheld].filter(([tag]) =>
      untested.some(({ intent, claim }) => tag.startsWith(`[${intent}/`) || tag.endsWith(`/${claim}]`)),
    ),
  );
};
