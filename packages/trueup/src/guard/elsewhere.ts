import { relative } from "node:path";
import type { ClaimResult, Report } from "../report/model.ts";
import { keepingFindings, newSince } from "../report/since.ts";
import { nested } from "./nesting.ts";

type Telling = (listed: string, remedies: string) => string;

const inAnotherFile: Telling = (listed, remedies) => `This edit goes through, but it causes a finding in another file.

${nested(listed)}

Do this next:
- If this edit is one step of a move, or another reader follows, go on.
- If not, settle it now. Until then, the full check fails and any other edit of that file is refused.

To see the remedy, run:
${nested(remedies)}`;

const inNoSingleFile: Telling = (listed, remedies) => `This edit goes through, but it causes a finding that no single file holds.

${nested(listed)}

Do this next:
- If this edit is one step of a move, go on.
- If not, settle it now. Until then, the full check fails.

To see the remedy, run:
${nested(remedies)}`;

export interface ElsewhereInput {
  readonly report: Report;
  readonly path: string;
  readonly root: string;
  readonly command: string;
  readonly deferred?: readonly string[] | undefined;
  readonly reportBefore: () => Promise<Report>;
}

export async function notesOnFindingsElsewhere({
  report,
  path,
  root,
  command,
  deferred = [],
  reportBefore,
}: ElsewhereInput): Promise<readonly string[]> {
  const standing = keepingFindings(
    report.claims,
    ({ severity, file, readers }, claim) =>
      severity === "error" && file !== path && readers?.includes(path) === true && !deferred.includes(claim),
  );
  if (standing.length === 0) return [];

  const { claims: earlier } = await reportBefore();
  const caused = keepingFindings(standing, newSince(earlier));
  const notesOn = (claims: readonly ClaimResult[], telling: Telling): readonly string[] => {
    if (claims.length === 0) return [];

    const listed = claims.flatMap(({ claim, findings }) =>
      findings.map(({ file, message }) =>
        [file === null ? claim : `${claim}  ${relative(root, file)}`, nested(message)].join("\n"),
      ),
    );
    const remedies = claims.map(({ claim }) => `${command} --next=${claim}`);
    return [telling(listed.join("\n"), remedies.join("\n"))];
  };

  return [
    ...notesOn(keepingFindings(caused, ({ file }) => file !== null), inAnotherFile),
    ...notesOn(keepingFindings(caused, ({ file }) => file === null), inNoSingleFile),
  ];
}
