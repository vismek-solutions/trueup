import type { EdgeTarget } from "../graph/model.ts";
import type { Claim } from "./model.ts";

const NOTHING_REACHED = `No file matched the configured roots and extensions, so nothing was checked.

Do this:
- Fix \`include\` or \`extensions\` in the config.`;

const UNPARSED = `A file did not parse, so its imports, exports and declarations are unknown and every other claim reads it as empty.

Do this:
- Fix the syntax error the finding names, such as a merge conflict marker left in the file.
- If this edit is the first half of a change, send both halves as one edit.

Not the fix:
- Ignoring the file. Its imports would still go unread, and the run would claim more than it checked.`;

const theAnalysisReachedFiles: Claim = {
  name: "the-analysis-reached-files",
  check: ({ graph }) =>
    graph.files.size === 0
      ? {
          findings: [{ severity: "error", message: "no files were analysed", file: null, start: null }],
          guidance: NOTHING_REACHED,
        }
      : {
          findings: graph.unparsedFiles.map(({ path, message, start }) => ({
            severity: "error",
            message: `could not be parsed (${message}), so no claim can read it`,
            file: path,
            start,
          })),
          guidance: UNPARSED,
        },
};

const everyImportResolves: Claim = {
  name: "every-import-resolves",
  check: ({ graph }) => ({
    findings: graph.unresolvedImports.map((entry) => ({
      severity: "error",
      message: `imports ${entry.specifier}, which does not resolve (${entry.reason})`,
      file: entry.from,
      start: entry.start,
      specifier: entry.specifier,
    })),
    guidance: `A specifier did not resolve, so no rule can judge its edges.

Do this:
- Fix the path, the tsconfig paths, or the package exports.`,
  }),
};

interface EdgeClaim {
  readonly name: string;
  readonly guidance: string;
  readonly kind: EdgeTarget["kind"];
  readonly fault: string;
}

const edgesEndingIn = ({ name, guidance, kind, fault }: EdgeClaim): Claim => ({
  name,
  check: ({ graph }) => ({
    findings: graph.edges
      .filter((edge) => edge.to.kind === kind)
      .map((edge) => ({
        severity: "error",
        message: `imports ${edge.imported} from ${edge.specifier}, ${fault}`,
        file: edge.from,
        start: edge.start,
      })),
    guidance,
  }),
});

const everyImportedNameIsExported = edgesEndingIn({
  name: "every-imported-name-is-exported",
  kind: "missing-export",
  fault: "which does not export it",
  guidance: `The module resolved but exports no such name.

Do this:
- Correct the import, if the name is wrong.
- Or restore the re-export it used to travel through, if one was removed.`,
});

const everyImportedNameIsUnambiguous = edgesEndingIn({
  name: "every-imported-name-is-unambiguous",
  kind: "ambiguous",
  fault: "which re-exports it from more than one module",
  guidance: `Two star re-exports supply the same name, so no rule can say where it came from.

Do this:
- Export it from one place.
- Or re-export it by name rather than through a star.`,
});

export const resolutionClaims: readonly Claim[] = [
  theAnalysisReachedFiles,
  everyImportResolves,
  everyImportedNameIsExported,
  everyImportedNameIsUnambiguous,
];
