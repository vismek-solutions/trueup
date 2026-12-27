import { relative } from "node:path";
import type { ClaimResult, Finding, Report } from "../report/model.ts";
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

const keysOf = (claim: string, { file, symbols = [""] }: Finding): readonly string[] =>
  symbols.map((name) => `${claim}\0${file}\0${name}`);

const keepingFindings = (
  claims: readonly ClaimResult[],
  keep: (finding: Finding, claim: string) => boolean,
): readonly ClaimResult[] =>
  claims
    .map((claim) => ({ ...claim, findings: claim.findings.filter((finding) => keep(finding, claim.claim)) }))
    .filter(({ findings }) => findings.length > 0);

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
  const before = new Set(
    earlier.flatMap(({ claim, findings }) => findings.flatMap((finding) => keysOf(claim, finding))),
  );
  const caused = keepingFindings(standing, (finding, claim) =>
    keysOf(claim, finding).some((key) => !before.has(key)),
  );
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
