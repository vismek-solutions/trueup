import type { Results } from "../evidence/results.ts";
import type { Intent, Problem } from "../intent/model.ts";
import type { JudgedIntent } from "./model.ts";
import { tagOf, tagsIn } from "./tags.ts";

export type FilesByName = ReadonlyMap<string, readonly string[]>;

const heldBy = (intents: readonly Intent[]): ReadonlySet<string> =>
  new Set(intents.flatMap(({ id, claims }) => claims.map((claim) => tagOf(id, claim.id))));

export const unknownTags = (intents: readonly Intent[], results: Results): readonly Problem[] => {
  const held = heldBy(intents);
  return results.files.flatMap(({ file, tests }) =>
    tests.flatMap(({ title }) =>
      tagsIn(title)
        .filter((tag) => !held.has(tag))
        .map((tag) => ({
          file,
          says: `the test "${title}" names ${tag}, and no intent holds that claim`,
          fix: "correct the title or add the claim, then run the tests again",
        })),
    ),
  );
};

export interface TestsSeen {
  readonly recorded: number;
  readonly unclaimed: readonly { readonly file: string; readonly titles: readonly string[] }[];
}

export const testsSeenIn = ({ files }: Results): TestsSeen => ({
  recorded: files.flatMap(({ tests }) => tests).length,
  unclaimed: files
    .map(({ file, tests }) => ({
      file,
      titles: tests.map(({ title }) => title).filter((title) => tagsIn(title).length === 0),
    }))
    .filter(({ titles }) => titles.length > 0),
});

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
