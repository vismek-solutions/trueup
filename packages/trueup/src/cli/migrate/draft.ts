import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { CONFIG_FORMAT } from "@vismek-solutions/trueup-schema";
import type { ConfigKind } from "../../config/keys.ts";
import type { ArchitectureConfig } from "../../config/model.ts";
import { importedFrom, messageOf } from "../../config/specifiers.ts";
import { rulesFrom } from "../../config/written/rules.ts";
import { ruleSourcesOf } from "./rules.ts";
import { type PlainConfig, settingsOf } from "./settings.ts";

/** A `trueup.yaml` that is written nowhere yet. */
export interface Draft {
  readonly from: string;
  readonly to: string;
  readonly text: string;
  readonly config: ArchitectureConfig;
  readonly ruleFiles: readonly string[];
}

export type Drafted =
  | { readonly kind: "ready"; readonly draft: Draft }
  | { readonly kind: "blocked"; readonly from: string; readonly problems: readonly string[] };

const PARSE = {
  root: CONFIG_FORMAT.parseRoot,
  member: CONFIG_FORMAT.parseMember,
} satisfies Record<ConfigKind, unknown>;

interface Written {
  readonly to: string;
  readonly root: string;
  readonly text: string;
  readonly settings: PlainConfig;
}

type Rules = NonNullable<ArchitectureConfig["rules"]>;

const changedRules = async (
  { to, root }: Written,
  written: Parameters<typeof rulesFrom>[2],
  rules: Rules,
): Promise<string[]> => {
  try {
    const found = await rulesFrom(to, root, written);
    return rules.flatMap((rule, at) =>
      found[at] === rule ? [] : [`rules[${at}] is another rule in the new file than ${rule.name}.`],
    );
  } catch (failure) {
    return messageOf(failure).split("\n");
  }
};

const differencesIn = async (kind: ConfigKind, written: Written, rules: Rules): Promise<string[]> => {
  const { to, text, settings } = written;
  const parsed = PARSE[kind](to, text);
  if (parsed.kind === "newer") return [`the new file would have the format ${parsed.format}, which is too new.`];
  if (parsed.kind === "invalid") return parsed.problems.map(({ says, fix }) => `${says}. What to do: ${fix}.`);

  const read: PlainConfig = { ...parsed.config };
  const changed = Object.keys({ ...settings, ...read }).filter((key) => !isDeepStrictEqual(read[key], settings[key]));
  if (changed.length > 0) return changed.map((key) => `${key} reads back from the new file as something else.`);

  return await changedRules(written, parsed.config.rules ?? [], rules);
};

export const draftOf = async (from: string, kind: ConfigKind, root: string): Promise<Drafted> => {
  const { default: config } = (await importedFrom(from)) as { default: ArchitectureConfig };
  const { rules = [] } = config;

  const problems: string[] = [];
  const sources = rules.length === 0 ? [] : await ruleSourcesOf(from);
  const settings = settingsOf({ ...config }, sources, (at, says) => {
    problems.push(`${at} ${says}`);
  });
  if (problems.length > 0) return { kind: "blocked", from, problems };

  const to = join(dirname(from), CONFIG_FORMAT.file);
  const text = CONFIG_FORMAT.textOf(settings);
  const differences = await differencesIn(kind, { to, root, text, settings }, rules);
  if (differences.length > 0) return { kind: "blocked", from, problems: differences };

  const uses = ((settings.rules ?? []) as readonly { readonly use: string }[]).map(({ use }) => use);
  const ruleFiles = uses.filter((use) => use.startsWith(".")).map((use) => join(dirname(from), use));
  return { kind: "ready", draft: { from, to, text, config, ruleFiles } };
};
