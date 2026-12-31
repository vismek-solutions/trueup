import type { Runner, RunnerFinding, RunnerOutcome } from "../ports/runner.ts";
import type { Severity } from "../ports/severity.ts";
import { clonesIn, type FindingInput } from "./fallow-clones.ts";
import { createOffsetReader } from "./source-offset.ts";
import { absoluteIn, explainedBy, numberOf, objectOf, stringOf } from "./tool-output.ts";
import { asWritten, jsonRunner, readToolJson } from "./tool-process.ts";

const FALLOW_CHECK_SCHEMAS: ReadonlySet<unknown> = new Set([9, 10, 11, 12, 13]);

const FALLOW_CATEGORY_RULES: Readonly<Record<string, string>> = {
  unused_files: "unused-files",
  unused_exports: "unused-exports",
  unused_types: "unused-types",
  unused_enum_members: "unused-enum-members",
  unused_class_members: "unused-class-members",
  unused_dependencies: "unused-dependencies",
  unused_dev_dependencies: "unused-dev-dependencies",
  unused_optional_dependencies: "unused-optional-dependencies",
  unlisted_dependencies: "unlisted-dependencies",
  type_only_dependencies: "type-only-dependencies",
  test_only_dependencies: "test-only-dependencies",
  dev_dependencies_in_production: "dev-dependencies-in-production",
  unused_dependency_overrides: "unused-dependency-overrides",
  misconfigured_dependency_overrides: "misconfigured-dependency-overrides",
  unused_catalog_entries: "unused-catalog-entries",
  empty_catalog_groups: "empty-catalog-groups",
  unresolved_catalog_references: "unresolved-catalog-references",
  private_type_leaks: "private-type-leaks",
  duplicate_exports: "duplicate-exports",
  circular_dependencies: "circular-dependencies",
  re_export_cycles: "re-export-cycle",
  route_collisions: "route-collision",
  dynamic_segment_name_conflicts: "dynamic-segment-name-conflict",
  invalid_client_exports: "invalid-client-export",
  misplaced_directives: "misplaced-directive",
  mixed_client_server_barrels: "mixed-client-server-barrel",
  policy_violations: "policy-violation",
  stale_suppressions: "stale-suppressions",
};

// fallow ships private-type-leaks off, and asking for a category whose rule is off fails the runner
const OFF_IN_FALLOW: ReadonlySet<string> = new Set(["private_type_leaks"]);

export const FALLOW_CATEGORIES: readonly string[] = Object.keys(FALLOW_CATEGORY_RULES);

export const DEFAULT_FALLOW_CATEGORIES: readonly string[] = FALLOW_CATEGORIES.filter(
  (category) => !OFF_IN_FALLOW.has(category),
);

const silencedIn = async (
  command: readonly string[],
  root: string,
  categories: readonly string[],
): Promise<readonly string[] | null> => {
  const args = ["config", "--root", root, "--format", "json"];
  const resolved = await readToolJson({ command, args, cwd: root });
  if (resolved.kind === "failed") return null;

  const rules = objectOf(resolved.payload.rules);
  if (rules === null) return null;

  return categories
    .map((category) => FALLOW_CATEGORY_RULES[category])
    .filter((rule): rule is string => rule !== undefined && rules[rule] === "off");
};

export type DuplicationMode = "strict" | "mild" | "weak" | "semantic";

export interface FallowDuplicationOptions {
  readonly mode?: DuplicationMode | undefined;
  readonly minLines?: number | undefined;
  readonly minTokens?: number | undefined;
}

export interface FallowRunnerOptions {
  readonly command?: readonly string[] | undefined;
  readonly categories?: readonly string[] | undefined;
  readonly duplication?: FallowDuplicationOptions | undefined;
  readonly severity?: Severity | undefined;
}

interface RawSite {
  readonly path?: unknown;
  readonly line?: unknown;
  readonly col?: unknown;
}

interface RawFinding extends RawSite, Readonly<Record<string, unknown>> {
  readonly files?: unknown;
  readonly member_name?: unknown;
  readonly parent_name?: unknown;
  readonly effective_severity?: unknown;
}

type Payload =
  | { readonly kind: "payload"; readonly check: Record<string, unknown>; readonly dupes: unknown }
  | { readonly kind: "failed"; readonly reason: string };

const SUBJECT_FIELDS = [
  "export_name",
  "package_name",
  "entry_name",
  "raw_key",
  "catalog_name",
  "url",
  "directive",
  "rule_id",
] as const;

const SITE_LISTS = ["locations", "imported_from"] as const;

const subjectOf = (raw: RawFinding): string => {
  if (Array.isArray(raw.files)) return raw.files.join(" -> ");

  const member = stringOf(raw.member_name);
  if (member !== null) {
    const parent = stringOf(raw.parent_name);
    return parent === null ? member : `${parent}.${member}`;
  }

  const named = SUBJECT_FIELDS.map((field) => stringOf(raw[field])).find((name) => name !== null);
  return named ?? "";
};

const sitesOf = (raw: RawFinding): readonly RawSite[] => {
  const listed = SITE_LISTS.map((field) => raw[field]).find(Array.isArray);
  if (listed !== undefined) return listed as readonly RawSite[];

  const first = Array.isArray(raw.files) ? raw.files[0] : undefined;
  return [{ path: raw.path ?? first, line: raw.line, col: raw.col }];
};

const severityOf = (raw: unknown): Severity => (raw === "warn" ? "warning" : "error");

const siteName = (site: RawSite): string | null => {
  const path = stringOf(site.path);
  const line = numberOf(site.line);
  return path === null || line === null ? null : `${path}:${line}`;
};

const describe = (category: string, raw: RawFinding, elsewhere: readonly RawSite[]): string => {
  const subject = subjectOf(raw);
  const what = category.replaceAll("_", " ");
  const described = subject === "" ? what : `${what}: ${subject}`;
  const others = elsewhere.map(siteName).filter((name) => name !== null);
  return others.length === 0 ? described : `${described}, also at ${others.join(" · ")}`;
};

const readPayload = (report: Record<string, unknown>): Payload => {
  const check = objectOf(report.check);
  if (check === null) return { kind: "failed", reason: "output carried no check section" };

  const schema = (check as { schema_version?: unknown }).schema_version;
  if (!FALLOW_CHECK_SCHEMAS.has(schema)) {
    return {
      kind: "failed",
      reason: `check schema ${String(schema)} is not one of the expected ${[...FALLOW_CHECK_SCHEMAS].join(", ")}`,
    };
  }

  return { kind: "payload", check, dupes: report.dupes };
};

const findingOf = (
  category: string,
  raw: RawFinding,
  { root, offsetOf, severity, command }: FindingInput,
): RunnerFinding => {
  const rule = FALLOW_CATEGORY_RULES[category];
  const [site = {}, ...elsewhere] = sitesOf(raw);
  const path = absoluteIn(root, stringOf(site.path));
  const line = numberOf(site.line);
  const column = numberOf(site.col) ?? 0;

  return {
    category,
    message: describe(category, raw, elsewhere),
    file: path,
    start: path === null || line === null ? null : offsetOf(path, line, column),
    severity: severity ?? severityOf(raw.effective_severity),
    ...(rule === undefined ? {} : { explained: explainedBy(command, rule) }),
  };
};

const findingsIn = (
  check: Record<string, unknown>,
  category: string,
  input: FindingInput,
): readonly RunnerFinding[] | null => {
  const entries = check[category];
  return Array.isArray(entries)
    ? entries.map((entry) => findingOf(category, entry as RawFinding, input))
    : null;
};

const duplicationArgs = ({ mode, minLines, minTokens }: FallowDuplicationOptions): string[] => [
  ...(mode === undefined ? [] : ["--dupes-mode", mode]),
  ...(minLines === undefined ? [] : ["--dupes-min-lines", String(minLines)]),
  ...(minTokens === undefined ? [] : ["--dupes-min-tokens", String(minTokens)]),
];

export function fallowRunner(options: FallowRunnerOptions = {}): Runner {
  const command = options.command ?? ["npx", "--yes", "fallow@3.57.0"];
  const categories = options.categories ?? [...DEFAULT_FALLOW_CATEGORIES];
  const severity = options.severity;
  const duplication = options.duplication;
  const extra = duplication === undefined ? [] : duplicationArgs(duplication);

  const runner = jsonRunner({
    name: "fallow",
    invoke: (root) => ({
      command,
      args: ["--root", root, "--format", "json", "--quiet", ...extra],
      cwd: root,
    }),
    read: async (source, root): Promise<RunnerOutcome> => {
      const payload = readPayload(source.payload);
      if (payload.kind === "failed") return payload;

      const silenced = await silencedIn(command, root, categories);
      if (silenced === null)
        return { kind: "failed", reason: "its resolved rule severities were unreadable" };
      if (silenced.length > 0) {
        return {
          kind: "failed",
          reason: `these rules are off in fallow's own config, so the categories relying on them can never report: ${silenced.join(", ")}. Turn them on in fallow, or drop the category from the runner.`,
        };
      }

      const input: FindingInput = { root, offsetOf: createOffsetReader(root), severity, command };
      const found: RunnerFinding[] = [];
      for (const category of categories) {
        const entries = findingsIn(payload.check, category, input);
        if (entries === null) return { kind: "failed", reason: `output carried no ${category}` };
        found.push(...entries);
      }
      if (duplication === undefined) return { kind: "findings", findings: found };

      const clones = clonesIn(payload.dupes, input);
      if (clones === null) return { kind: "failed", reason: "output carried no clone groups" };
      return { kind: "findings", findings: [...found, ...clones] };
    },
  });
  return asWritten(runner, { use: "fallow", ...options });
}
