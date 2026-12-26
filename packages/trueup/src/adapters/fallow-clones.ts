import type { RunnerFinding } from "../ports/runner.ts";
import type { Severity } from "../ports/severity.ts";
import type { OffsetOf } from "./source-offset.ts";
import { absoluteIn, explainedBy, numberOf, stringOf } from "./tool-output.ts";

export interface FindingInput {
  readonly root: string;
  readonly offsetOf: OffsetOf;
  readonly severity: Severity | undefined;
  readonly command: readonly string[];
}

interface RawInstance {
  readonly file?: unknown;
  readonly start_line?: unknown;
  readonly start_col?: unknown;
}

interface RawGroup {
  readonly instances?: unknown;
  readonly line_count?: unknown;
  readonly fingerprint?: unknown;
}

const DUPLICATION_CATEGORY = "code_duplication";

const placeOf = (raw: RawInstance): string | null => {
  const file = stringOf(raw.file);
  const line = numberOf(raw.start_line);
  return file === null || line === null ? null : `${file}:${line}`;
};

const cloneFindings = (group: RawGroup, input: FindingInput): readonly RunnerFinding[] => {
  const instances: readonly RawInstance[] = Array.isArray(group.instances) ? group.instances : [];
  const places = instances.map(placeOf);
  if (places.filter((place) => place !== null).length < 2) return [];

  const lines = numberOf(group.line_count) ?? 0;
  const fingerprint = stringOf(group.fingerprint) ?? places.join("|");

  return instances.flatMap((instance, at) => {
    const path = absoluteIn(input.root, stringOf(instance.file));
    const line = numberOf(instance.start_line);
    if (path === null || line === null) return [];

    const elsewhere = places.filter((place, other) => other !== at && place !== null);
    return [
      {
        category: DUPLICATION_CATEGORY,
        message: `${lines} lines written the same way at ${elsewhere.join(" · ")}`,
        file: path,
        start: input.offsetOf(path, line, numberOf(instance.start_col) ?? 0),
        severity: input.severity ?? "error",
        group: fingerprint,
        explained: explainedBy(input.command, "code-duplication"),
      },
    ];
  });
};

export const clonesIn = (dupes: unknown, input: FindingInput): readonly RunnerFinding[] | null => {
  if (dupes === null || typeof dupes !== "object") return null;

  const groups = (dupes as { clone_groups?: unknown }).clone_groups;
  return Array.isArray(groups) ? groups.flatMap((group) => cloneFindings(group as RawGroup, input)) : null;
};
