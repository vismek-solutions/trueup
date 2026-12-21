import type { Results } from "../evidence/results.ts";
import type { Intent, Problem } from "../intent/model.ts";
import { tagOf, tagsIn } from "./tags.ts";

export const unknownTags = (intents: readonly Intent[], results: Results): readonly Problem[] => {
  const known = new Set(intents.flatMap(({ id, claims }) => claims.map((claim) => tagOf(id, claim.id))));
  return results.files.flatMap(({ file, tests }) =>
    tests.flatMap(({ title }) =>
      tagsIn(title)
        .filter((tag) => !known.has(tag))
        .map((tag) => ({
          file,
          says: `the test "${title}" names ${tag}, and no intent holds that claim`,
          fix: "correct the title or add the claim, then run the tests again",
        })),
    ),
  );
};
