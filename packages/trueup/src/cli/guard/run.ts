import { baselinePathIn, readBaseline } from "../../adapters/baseline-file.ts";
import { contextFor, type Host, hostOf, sweepIn, verdictFor } from "../../adapters/claude-code-hook.ts";
import { commandIn, eventIn } from "../../adapters/commands/hook.ts";
import { readSource } from "../../adapters/node-files.ts";
import type { ParsingIn } from "../command.ts";
import { check, placementOf } from "../../main.ts";
import { loadConfig, type LoadedConfig, messageOf, resolveInclude } from "../../config/load.ts";
import type { ResolvedConfig } from "../../config/model.ts";
import type { Root } from "../../config/roots.ts";
import { decideOnProposal, type ReasonOf } from "../../guard/decide.ts";
import { notesOnFindingsElsewhere } from "../../guard/elsewhere.ts";
import { unreadNotice } from "../../guard/unread.ts";
import type { Baseline } from "../../ports/baseline.ts";
import type { Decision, HookRequest } from "../../ports/proposal.ts";
import { applyBaseline, markingWhatStood } from "../../ratchet/apply.ts";
import { DEFAULT_COMMAND, withCommand } from "../../report/invocation.ts";
import type { Report } from "../../report/model.ts";
import { items, tagged } from "../tags.ts";
import { type Analysable, unanalysed } from "../preamble.ts";
import { claimTag } from "../reports/tagged.ts";
import { askedIn, type Start, targetOf } from "./asked.ts";
import { commandAnswer } from "./command.ts";
import { forgivingReWordings } from "./prior.ts";
import { sweepAnswer } from "./sweep.ts";

const ALREADY = "already there before this edit: ";

export interface RunGuardInput extends Start {
  readonly stdin: string;
  readonly write: (line: string) => void;
  readonly parsingIn?: ParsingIn | undefined;
}

interface Site {
  readonly root: string;
  readonly config: ResolvedConfig;
}

const spreadIn = (request: HookRequest): boolean => request.kind === "review" && request.spread;

const overlayOf = (request: HookRequest): Map<string, string> =>
  request.kind === "propose" ? new Map([[request.proposal.path, request.proposal.text]]) : new Map();

const withReach = (decision: Decision, path: string | null, { root, config }: Site) => {
  if (decision.verdict === "allow" || path === null) return decision;

  const placement = placementOf({ root, path, zones: config.zones, boundaries: config.boundaries });
  if (placement.zone === null) return decision;

  const footer = tagged("reach", items(placement.mayReach), { from: placement.zone }).join("\n");
  return { ...decision, reasons: [...decision.reasons, footer] };
};

interface Judged extends Site {
  readonly report: Report;
  readonly reportBefore: () => Promise<Report>;
}

const withNote = async (
  decision: Decision,
  request: HookRequest,
  { root, config, report, reportBefore }: Judged,
): Promise<Decision> => {
  if (decision.verdict !== "allow" || request.kind !== "propose") return decision;

  const noted = await notesOnFindingsElsewhere({
    report,
    path: request.proposal.path,
    root,
    command: config.command ?? DEFAULT_COMMAND,
    deferred: config.deferAtWrite,
    reportBefore,
  });
  return { ...decision, reasons: [...decision.reasons, ...noted] };
};

const taggedReason: ReasonOf = ({ claim, file, findings, guidance }) =>
  claimTag({
    attributes: { name: claim, ...(file === null ? {} : { file }), errors: String(findings.length) },
    findings: findings.map((finding) =>
      finding.file === null ? finding.message : `${finding.file} ${finding.message}`,
    ),
    guidance,
  }).join("\n");

interface Answer {
  readonly request: HookRequest;
  readonly decision: Decision;
  readonly spread: boolean;
  readonly host: Host;
  readonly notes?: readonly string[] | undefined;
  readonly failing?: boolean;
  readonly notice?: string | null;
}

const answerTo = ({ request, decision, spread, host, notes = [], failing = false, notice = null }: Answer): string | null =>
  request.kind === "review"
    ? contextFor(decision, { spread, failing, notes, notice, host })
    : verdictFor(decision, { notice, host });

const noticesIn = (report: Report, spread: boolean): Pick<Answer, "notes" | "failing"> => {
  const told = report.claims.flatMap(({ claim, aboutChange, findings }) => {
    // a spread review already lists every error
    const tellsErrors = aboutChange === true && !spread;

    return findings
      .filter(({ file, accepted }) => file === null && accepted !== true)
      .filter(({ severity }) => severity === "warning" || tellsErrors)
      .map(({ severity, message }) => ({ severity, note: `${claim}\n  ${message}` }));
  });

  return { notes: told.map(({ note }) => note), failing: told.some(({ severity }) => severity === "error") };
};

const analysed = (site: Analysable, path: string | null): boolean =>
  path === null || unanalysed(site, path) === null;

const arrivingAt = (request: HookRequest, path: string | null): boolean => {
  if (request.kind !== "propose" || path === null) return false;

  try {
    readSource(path);
    return false;
  } catch {
    return true;
  }
};

interface Rules extends LoadedConfig {
  readonly baseline: Baseline;
}

const baselineFor = (loaded: LoadedConfig): Rules | string => {
  try {
    return { ...loaded, baseline: readBaseline(baselinePathIn(loaded.root)) };
  } catch (failure) {
    return unreadNotice({ file: "the baseline", reason: messageOf(failure) });
  }
};

const rulesFrom = async (root: Root): Promise<Rules | string> => {
  try {
    return baselineFor(await loadConfig(root.path));
  } catch (failure) {
    const file = root.rules === null ? "the root rulebook" : "a rulebook";
    return unreadNotice({ file, reason: messageOf(failure) });
  }
};

// the user may have approved this very edit, so a review of it never says that a rule is broken
const ruledBy = (protection: Decision, request: HookRequest): Pick<Answer, "decision" | "notes"> =>
  request.kind === "review"
    ? { decision: { verdict: "allow", reasons: [] }, notes: protection.reasons }
    : { decision: protection };

interface Checking {
  readonly rules: Rules;
  readonly roots: readonly string[];
  readonly ignoreFiles: readonly string[];
  readonly parsingIn: ParsingIn | undefined;
}

const checkingFor = ({ rules: { root, config }, roots, ignoreFiles, parsingIn }: Checking) => {
  const parseSources = parsingIn?.(root);

  return async (overlay: ReadonlyMap<string, string>): Promise<Report> =>
    withCommand(
      await check({ ...config, root, roots, ignoreFiles, overlay, parseSources, runners: [] }),
      config.command ?? DEFAULT_COMMAND,
    );
};

type At = Omit<RunGuardInput, "stdin">;

async function editAnswer({ parsingIn, ...start }: At, payload: unknown): Promise<string | null> {
  const asked = await askedIn(start, payload);
  if (asked === null) return null;

  const { request, protection } = asked;
  const host = hostOf(payload);
  const loaded = asked.root === null ? null : await rulesFrom(asked.root);
  const notice = typeof loaded === "string" ? loaded : null;

  if (loaded === null || typeof loaded === "string" || protection.verdict !== "allow") {
    return answerTo({ request, ...ruledBy(protection, request), spread: false, host, notice });
  }
  if (request.kind === "opaque") return null;

  const { config, root, memberConfigs, baseline } = loaded;
  const target = targetOf(request);
  const arrivingRulebook = target !== null && loaded.owns(target) ? [target] : [];
  const rulebooks = [loaded.path, ...memberConfigs, ...arrivingRulebook];
  const spread = spreadIn(request);
  const checked = spread ? null : target;

  const roots = resolveInclude(root, config.include);
  if (!analysed({ root, config, roots }, checked)) return null;

  const checkWith = checkingFor({ rules: loaded, roots, ignoreFiles: rulebooks, parsingIn });
  const { report } = applyBaseline({ report: await checkWith(overlayOf(request)), baseline, root });
  const judged = forgivingReWordings(report, request);
  const arriving = arrivingAt(request, checked);
  const decide = (asReported: Report): Decision =>
    decideOnProposal({
      report: asReported,
      path: checked,
      root,
      arriving,
      deferred: config.deferAtWrite,
      reasonOf: taggedReason,
    });

  const reportBefore = (): Promise<Report> => checkWith(new Map());
  const first = decide(judged);
  const edits = request.kind === "propose" && !arriving;
  const decision =
    first.verdict === "deny" && edits
      ? decide(markingWhatStood({ report: judged, before: await reportBefore(), root }, ALREADY))
      : first;
  const told = await withNote(decision, request, { root, config, report: judged, reportBefore });
  const reach = withReach(told, checked, { root, config });
  return answerTo({ request, decision: reach, spread, host, ...noticesIn(report, spread) });
}

async function answerIn(at: At, payload: unknown): Promise<string | null> {
  const command = commandIn(payload);
  if (command !== null) return commandAnswer(at, command);

  const sweep = sweepIn(payload);
  if (sweep === null) return editAnswer(at, payload);

  const told = await sweepAnswer(at, sweep, eventIn(payload));
  return told === null && sweep.written ? editAnswer(at, payload) : told;
}

export async function runGuard({ stdin, ...at }: RunGuardInput): Promise<number> {
  let payload: unknown;
  try {
    payload = JSON.parse(stdin);
  } catch {
    return 0;
  }

  const answer = await answerIn(at, payload);
  if (answer !== null) at.write(answer);
  return 0;
}
