import { relative } from "node:path";
import type { ClaimResult, Finding, Report } from "../report/model.ts";
import { nested } from "./nesting.ts";

const telling = (listed: string, remedies: string): string =>
  `This edit goes through, but it causes a finding in another file.

${nested(listed)}

Do this next:
- If this edit is one step of a move, or another reader follows, go on.
- If not, settle it now. Until then, the full check fails and any other edit of that file is refused.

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

export async function noteOnOtherFiles({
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
  if (caused.length === 0) return [];

  const listed = caused.flatMap(({ claim, findings }) =>
    findings.map(({ file, message }) => `${claim}  ${relative(root, file ?? "")}\n${nested(message)}`),
  );
  const remedies = caused.map(({ claim }) => `${command} --next=${claim}`);
  return [telling(listed.join("\n"), remedies.join("\n"))];
}
