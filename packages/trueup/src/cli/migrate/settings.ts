import type { MemberConfig } from "../../config/model.ts";
import type { Runner } from "../../ports/runner.ts";
import type { RuleSource } from "./rules.ts";

export type PlainConfig = Readonly<Record<string, unknown>>;

/** Takes what a `trueup.yaml` cannot hold: where it is, and what a person has to do. */
export type Refuse = (at: string, says: string) => void;

type Rule = NonNullable<MemberConfig["rules"]>[number];
type Convert = (value: unknown, at: string) => unknown;
type Converts = ReadonlyMap<string, Convert>;

const isPlain = (value: unknown): value is PlainConfig => {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
};

const kindOf = (value: unknown): string => {
  if (typeof value === "number" || value === null || value === undefined) return String(value);
  if (typeof value !== "object") return `a ${typeof value}`;
  return `an object of the class ${value.constructor.name}`;
};

const convertFields = (value: PlainConfig, at: string, convertFor: (key: string) => Convert): PlainConfig =>
  Object.fromEntries(
    Object.entries(value)
      .filter(([, held]) => held !== undefined)
      .map(([key, held]) => [key, convertFor(key)(held, at === "" ? key : `${at}.${key}`)]),
  );

const plainInto = (refuse: Refuse): Convert => {
  const plain: Convert = (value, at) => {
    if (typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)) return value;
    if (Array.isArray(value)) return Array.from(value, (entry, index) => plain(entry, `${at}[${index}]`));
    if (isPlain(value)) return convertFields(value, at, () => plain);

    return refuse(at, `holds ${kindOf(value)}, which trueup.yaml cannot carry. Write a text, a number, true, false or a list.`);
  };
  return plain;
};

const each =
  (convert: Convert): Convert =>
  (value, at) =>
    (value as readonly unknown[]).map((entry, index) => convert(entry, `${at}[${index}]`));

const ruleInto =
  (sources: readonly RuleSource[], refuse: Refuse): Convert =>
  (value, at) => {
    const rule = value as Rule;
    const exporting = sources.filter(({ rules }) => rules.includes(rule));
    const alone = exporting.findLast(({ rules }) => rules.length === 1);
    if (alone !== undefined) return { use: alone.use };

    const shared = exporting.at(-1);
    const remedy =
      shared === undefined
        ? `is the rule ${rule.name}, which no imported file exports. Move it to a file of its own, export it there and import it.`
        : `is the rule ${rule.name} from ${shared.use}, which exports ${shared.rules.length} rules. Give each rule a file of its own.`;
    return refuse(at, `${remedy} The new file needs a zone, and your tsconfig.json has to include it.`);
  };

const runnerInto =
  (plain: Convert, refuse: Refuse): Convert =>
  (value, at) => {
    const { name, written } = value as Runner;
    if (written !== undefined) return plain(written, at);

    return refuse(
      at,
      `is the runner ${name}, which was made or changed by hand. Use biome, oxlint, eslint or fallow as trueup provides it, or keep this file.`,
    );
  };

/** The settings of a configuration as plain data. The result counts only when nothing was refused. */
export const settingsOf = (config: PlainConfig, sources: readonly RuleSource[], refuse: Refuse): PlainConfig => {
  const plain = plainInto(refuse);

  const governs: Convert = (_, at) =>
    refuse(at, "has no place in trueup.yaml. Add the zones that the rule leaves alone to allow, and remove governs.");
  const boundary: Convert = (value, at) =>
    convertFields(value as PlainConfig, at, (key) => (key === "governs" ? governs : plain));

  const special: Converts = new Map([
    ["boundaries", each(boundary)],
    ["changes", (_, at) => refuse(at, "has no place in trueup.yaml, which reads the changes from git. Remove it, or keep this file.")],
    ["rules", each(ruleInto(sources, refuse))],
    ["runners", each(runnerInto(plain, refuse))],
  ]);
  return convertFields(config, "", (key) => special.get(key) ?? plain);
};
