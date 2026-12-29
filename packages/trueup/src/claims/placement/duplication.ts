import type { Project } from "../../project/model.ts";
import type { Finding } from "../../report/model.ts";
import { SIBLINGS_APART } from "../isolation/groups.ts";
import type { Claim } from "../model.ts";
import type { PlacedBy } from "./homes.ts";
import { type Copy, type Duplicate, sharedCopies } from "./shared-copy.ts";

const COPY_IN_A_TEST = `
- A copy in a test and one in the code: never import it to work out an expected value, because the test would compare the code with itself. Write the finished value out in the test instead, and delete that copy. A copy that only prepares the test may be imported.`;

const REPORTED_ANYWHERE = `
- When the finding says colocation reports it anywhere else, a new zone closes nothing, because a zone with a role does not count as a reader. Move the code that uses the copy out of that zone, into one without a role, so that two zones read it.`;

const KEPT_APART = `
- When the finding names \`${SIBLINGS_APART}\`, the new zone has to lie outside that group, or in a directory the group shares through \`except\`.`;

interface Met {
  readonly testAndCode: boolean;
  readonly shutOut: boolean;
  readonly keptApart: boolean;
}

const guidanceFor = ({ testAndCode, shutOut, keptApart }: Met): string => `The same declaration is written in more than one file.

Do this:${testAndCode ? COPY_IN_A_TEST : ""}
- Keep one copy where every caller may reach it, and delete the rest.
- Copies in different zones: the finding names the zones that may hold the one you keep. If it names none, declare one that every caller may reach.${keptApart ? KEPT_APART : ""}${shutOut ? REPORTED_ANYWHERE : ""}
- Copies in two packages where none may: keep the copy in a third package, and name it under \`allow\` in both.
- Moving into a new file: write it whole first, then delete the copies before you edit it again.
- Moving into an existing file: delete the copies, add it there, then import it. An edit made while a second copy stands can be refused.

Not the fix: rewording one copy until it stops matching. Renaming does not close this either, because the name is not compared.

Two copies that mean different things stay apart: say so, and leave the finding for a person to accept.`;

const collapsed = (text: string): string =>
  text
    .replace(/\s+/gu, " ")
    .replace(/([([{]) /gu, "$1")
    .replace(/(?:, ?| )(?=[)\]}])/gu, "")
    .trim();

const filesOf = (copies: readonly Copy[]): readonly string[] => [...new Set(copies.map(({ file }) => file))];

const isInTests = (project: Project, file: string): boolean => {
  const zone = project.zoneOf(file);
  return zone !== null && project.roleOf(zone) === "tests";
};

const duplicatesIn = (project: Project, minSize: number): readonly Duplicate[] => {
  const byKey = new Map<string, Duplicate & { copies: Copy[] }>();

  for (const file of project.files) {
    for (const { text, name, kind, literal, start, end } of project.declarationsIn(file)) {
      const body = collapsed(text);
      if (body.length < minSize) continue;

      const key = literal && isInTests(project, file) ? `${body}\0tests` : body;
      const seen = byKey.get(key) ?? { key, name, kind, copies: [] };
      seen.copies.push({ file, name, start, end });
      byKey.set(key, seen);
    }
  }

  return [...byKey.values()]
    .filter(({ copies }) => filesOf(copies).length > 1)
    .sort((left, right) => (left.key < right.key ? -1 : 1));
};

const findingsFor = (project: Project, { key, copies }: Duplicate, ending: string): readonly Finding[] =>
  copies.map((copy) => {
    const elsewhere = filesOf(copies)
      .filter((file) => file !== copy.file)
      .map((file) => project.relative(file))
      .sort();

    return {
      severity: "error" as const,
      message: `declares ${copy.name}, which is written the same way in ${elsewhere.join(", ")}${ending}`,
      file: copy.file,
      start: copy.start,
      group: key,
      symbols: [copy.name],
    };
  });

export interface DuplicationInput extends PlacedBy {
  readonly minSize: number;
}

const isBetweenTestAndCode = (project: Project, { copies }: Duplicate): boolean => {
  const inTests = copies.filter(({ file }) => isInTests(project, file));

  return inTests.length > 0 && inTests.length < copies.length;
};

export function duplicationClaim({ minSize, ...placedBy }: DuplicationInput): Claim {
  return {
    name: "no-declaration-is-written-twice",
    check: ({ project }) => {
      const duplicates = duplicatesIn(project, minSize);
      const shared = sharedCopies(project, duplicates, placedBy);

      return {
        findings: duplicates.flatMap((duplicate) =>
          findingsFor(project, duplicate, shared.get(duplicate)?.ending ?? ""),
        ),
        guidance: guidanceFor({
          testAndCode: duplicates.some((duplicate) => isBetweenTestAndCode(project, duplicate)),
          shutOut: [...shared.values()].some(({ shutOut }) => shutOut),
          keptApart: [...shared.values()].some(({ keptApart }) => keptApart),
        }),
      };
    },
  };
}
