import { join } from "node:path";
import { CONFIG_FORMAT } from "@vismek-solutions/trueup-schema";
import { sourceOrNull } from "../../adapters/node-files.ts";
import { type Calculated, calculatedIn } from "../../adapters/parse/oxc-calculated.ts";
import { parseEach } from "../../adapters/parse/oxc-parse.ts";
import { placementOf } from "../../main.ts";
import type { Baseline } from "../../ports/baseline.ts";
import { type Analysable, unanalysed } from "../preamble.ts";
import type { Draft } from "./draft.ts";

const PROTECTING_FILES = [
  "CODEOWNERS",
  ".github/CODEOWNERS",
  ".gitlab/CODEOWNERS",
  "docs/CODEOWNERS",
  ".claude/settings.json",
  ".claude/settings.local.json",
];

const FALLOW_FILES = [".fallowrc.json", ".fallowrc.jsonc", "fallow.toml", ".fallow.toml"];

const OLD_NAME = "trueup.config.";
const PLAIN_WRITE = /\bwrite["']?\s*:\s*true\b/;

interface Source {
  readonly draft: Draft;
  readonly commented: readonly number[];
  readonly calculated: readonly number[];
  readonly code: string;
}

const lineAt = (text: string, offset: number): number => text.slice(0, offset).split("\n").length;

const linesOf = (text: string, places: readonly { readonly start: number }[]): readonly number[] =>
  [...new Set(places.map(({ start }) => lineAt(text, start)))].sort((left, right) => left - right);

const CARRIED: ReadonlySet<string> = new Set(["rules import", "runners import-call"]);

const staysBehind = ({ key, form }: Calculated): boolean =>
  !CARRIED.has(`${key} ${form}`) && !(key === null && form === "import-call");

const sourceOf = (draft: Draft): Source => {
  const text = sourceOrNull(draft.from) ?? "";
  const comments = parseEach(new Map([[draft.from, text]])).get(draft.from)?.comments ?? [];
  return {
    draft,
    commented: linesOf(text, comments),
    calculated: linesOf(text, calculatedIn(draft.from, text).filter(staysBehind)),
    code: comments.reduce((code, { start, end }) => code.slice(0, start) + " ".repeat(end - start) + code.slice(end), text),
  };
};

const repairsInCi = ({ draft, code }: Source): boolean => {
  const repairs = (draft.config.runners ?? []).some(({ written }) => written?.use !== "fallow" && written?.write === true);
  return repairs && (PLAIN_WRITE.test(code) || !/\bCI\b/.test(code));
};

const linesNaming = (root: string, files: readonly string[]): readonly string[] =>
  files.flatMap((file) =>
    (sourceOrNull(join(root, file)) ?? "")
      .split("\n")
      .flatMap((line, index) => (line.includes(OLD_NAME) ? [`${file}, line ${index + 1}`] : [])),
  );

const listed = (said: string, entries: readonly string[]): readonly string[] =>
  entries.length === 0 ? [] : [said, ...entries.map((entry) => `  ${entry}`)];

export interface Migrated {
  readonly analysed: Analysable;
  readonly drafts: readonly Draft[];
  readonly baseline: Baseline;
  readonly shown: (path: string) => string;
}

const liesInNoZone = (analysed: Analysable, path: string): boolean => {
  const { root, config } = analysed;
  if (unanalysed(analysed, path) !== null) return false;
  return placementOf({ root, path, zones: config.zones, boundaries: config.boundaries ?? [] }).zone === null;
};

/** What the new files cannot do by themselves, one thing for each entry and its details under it. */
export const notesFor = ({ analysed, drafts, baseline, shown }: Migrated): readonly string[] => {
  const { root } = analysed;
  const sources = drafts.map(sourceOf);
  const ruleFiles = new Set(drafts.flatMap((draft) => draft.ruleFiles));
  const recorded = new Set(baseline.entries.flatMap(({ file }) => (file === null ? [] : [join(root, file)])));

  const places = (held: "commented" | "calculated"): readonly string[] =>
    sources
      .filter((source) => source[held].length > 0)
      .map((source) => `${shown(source.draft.from)}, ${source[held].length === 1 ? "line" : "lines"} ${source[held].join(", ")}`);

  return [
    ...listed("Comments did not move. Copy the ones you need:", places("commented")),
    ...listed(
      "These lines calculate a value, for example from the environment. The new file holds the result of this run:",
      places("calculated"),
    ),
    ...listed(
      "With `write: true`, trueup.yaml repairs files only while CI is not set. The old file repaired them there too:",
      sources.filter(repairsInCi).map(({ draft }) => shown(draft.from)),
    ),
    ...listed(
      "These rule files lie in no zone, which the check reports after the switch. Give each one a zone:",
      [...ruleFiles].filter((path) => liesInNoZone(analysed, path)).map(shown),
    ),
    ...listed(
      `These lines name an old file. Write ${CONFIG_FORMAT.file} there instead:`,
      linesNaming(root, PROTECTING_FILES),
    ),
    ...listed(
      ruleFiles.size === 0
        ? "These lines name an old file for fallow. Remove its name there, since nothing has to take its place:"
        : `These lines name an old file for fallow. Name the rule files there instead, since ${CONFIG_FORMAT.file} imports nothing:`,
      linesNaming(root, FALLOW_FILES),
    ),
    ...listed(
      "The baseline holds findings about these files, which fail as new after the switch. Once nothing else is new, run the check with `--update-baseline`:",
      drafts.flatMap(({ from }) => (recorded.has(from) ? [shown(from)] : [])),
    ),
  ];
};
