import { relative } from "node:path";
import type { Decision } from "../ports/proposal.ts";
import type { ClaimResult, Finding, Report } from "../report/model.ts";
import { nested } from "./nesting.ts";

const ALLOW: Decision = { verdict: "allow", reasons: [] };

export interface RefusedFinding {
  readonly file: string | null;
  readonly message: string;
}

export interface Refusal {
  readonly claim: string;
  readonly file: string | null;
  readonly findings: readonly RefusedFinding[];
  readonly guidance: string;
  readonly writeFirst?: string | undefined;
}

export type ReasonOf = (refusal: Refusal) => string;

const findingText = ({ file, message }: RefusedFinding): string => {
  const [first = "", ...rest] = message.split("\n");

  return nested([`${file === null ? "" : `${file}  `}${first}`, ...rest.map((line) => `  ${line}`)].join("\n"));
};

const plainReason: ReasonOf = ({ claim, file, findings, guidance, writeFirst }) =>
  [
    file === null ? claim : `${claim}  ${file}`,
    ...findings.map(findingText),
    "  ────────",
    nested(guidance),
    ...(writeFirst === undefined ? [] : ["", nested(writeFirst)]),
  ].join("\n");

export interface DecideInput {
  readonly report: Report;
  readonly path: string | null;
  readonly root: string;
  readonly arriving?: boolean | undefined;
  readonly deferred?: readonly string[] | undefined;
  readonly reasonOf?: ReasonOf | undefined;
}

const RELOCATED = "no-declaration-is-written-twice";

const COPY_LANDS = "This new file goes through, but it holds a copy of something that stands in another file.";

const COPY_NEXT = `Do this next:
- If you are moving it, delete the other copy now. Until then, an edit that leaves the copy in this file is refused.
- If you are not, keep one copy and import it.
- If a test works out an expected value with it, write that value out in the test instead. Importing it would compare the code with itself.`;

const shortened = (root: string, file: string): string => relative(root, file) || file;

const errorsAt = ({ findings }: ClaimResult, path: string | null): readonly Finding[] =>
  findings.filter((finding) => finding.severity === "error" && (path === null || finding.file === path));

const allowanceTelling = (copies: readonly Finding[]): Decision => {
  if (copies.length === 0) return ALLOW;

  const listed = nested(copies.map((copy) => copy.message).join("\n"));
  return { verdict: "allow", reasons: [[COPY_LANDS, listed, COPY_NEXT].join("\n\n")] };
};

export function decideOnProposal({
  report,
  path,
  root,
  arriving = false,
  deferred = [],
  reasonOf = plainReason,
}: DecideInput): Decision {
  const isMoving = ({ claim }: ClaimResult): boolean => arriving && claim === RELOCATED;
  const judged = report.claims.filter(({ claim }) => !deferred.includes(claim));

  const reasons = judged.flatMap((claim) => {
    const hits = errorsAt(claim, path);
    if (hits.length === 0 || isMoving(claim)) return [];

    return [
      reasonOf({
        claim: claim.claim,
        file: path === null ? null : shortened(root, path),
        findings: hits.map((hit) => ({
          file: path !== null || hit.file === null ? null : shortened(root, hit.file),
          message: hit.message,
        })),
        guidance: claim.guidance,
        writeFirst: claim.writeFirst,
      }),
    ];
  });
  if (reasons.length > 0) return { verdict: "deny", reasons };

  return allowanceTelling(judged.flatMap((claim) => errorsAt(claim, path)));
}
