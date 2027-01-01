import type { BoundaryRule } from "../claims/boundary.ts";
import type { SharedSibling } from "../claims/isolation/sharing.ts";
import type { IsolationRule } from "../claims/isolation/siblings.ts";
import type { ReviewBudget } from "../claims/review/budget.ts";
import type { SeamRule } from "../claims/seam.ts";
import type { ProtectionRule } from "../ports/protection.ts";
import type { TextSettings } from "../text/claims.ts";
import type { WordSwap } from "../text/checks/wording.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import type { ArchitectureConfig, MemberConfig, ZoneGrant } from "./model.ts";

const ROOT: Record<keyof ArchitectureConfig, true> = {
  assets: true,
  boundaries: true,
  changes: true,
  colocation: true,
  command: true,
  deferAtWrite: true,
  duplication: true,
  extensions: true,
  externals: true,
  ignoreDirectories: true,
  include: true,
  isolate: true,
  maxFilesPerDirectory: true,
  memberNames: true,
  members: true,
  protect: true,
  readerships: true,
  reviewable: true,
  rules: true,
  runners: true,
  seams: true,
  testInternals: true,
  text: true,
  zones: true,
};

const MEMBER: Record<keyof MemberConfig, true> = {
  allow: true,
  boundaries: true,
  doorsFromExports: true,
  isolate: true,
  maxFilesPerDirectory: true,
  rules: true,
  seams: true,
  zones: true,
};

export type ConfigKind = "root" | "member";

export const named = (values: readonly string[]): string => `\`${values.join("`, `")}\``;

const accepted = (kind: ConfigKind): Record<string, true> => (kind === "root" ? ROOT : MEMBER);

const other = (kind: ConfigKind): ConfigKind => (kind === "root" ? "member" : "root");

const elsewhere = (keys: readonly string[], kind: ConfigKind): string =>
  keys.length === 0 ? "" : ` ${named(keys)} belongs in the ${other(kind)} configuration.`;

const UNREAD = "A key it does not read is ignored, so the run makes one fewer claim than you configured and nothing says so.";

interface Shape {
  readonly named: string;
  readonly plural?: boolean;
  readonly keys: Readonly<Record<string, true>>;
  readonly within?: Readonly<Record<string, Shape>>;
}

const ZONE: Shape = {
  named: "a zone",
  keys: { name: true, patterns: true, description: true, role: true, shared: true } satisfies Record<
    keyof ZoneDefinition,
    true
  >,
};

const BOUNDARY: Shape = {
  named: "a boundary rule",
  keys: { from: true, allow: true, anchor: true, ignoreTypeOnly: true, governs: true } satisfies Record<
    keyof BoundaryRule,
    true
  >,
};

const SEAM: Shape = {
  named: "a seam rule",
  keys: { generic: true, domain: true, allow: true, minLiteralLength: true } satisfies Record<keyof SeamRule, true>,
};

const ISOLATION: Shape = {
  named: "an isolation rule",
  keys: { siblings: true, except: true, wiring: true } satisfies Record<keyof IsolationRule, true>,
  within: {
    except: { named: "a shared sibling", keys: { shared: true, allow: true } satisfies Record<keyof SharedSibling, true> },
  },
};

const TEXT: Shape = {
  named: "the text settings",
  plural: true,
  keys: {
    files: true,
    comments: true,
    strings: true,
    marks: true,
    words: true,
    maxSentenceWords: true,
    maxParagraphSentences: true,
    maxInlineCodeWords: true,
    links: true,
    maxSectionWordsWithoutExample: true,
  } satisfies Record<keyof TextSettings, true>,
  within: { words: { named: "a word swap", keys: { word: true, instead: true } satisfies Record<keyof WordSwap, true> } },
};

const REVIEW: Shape = {
  named: "the review budget",
  keys: { additions: true, deletions: true, severity: true, nearing: true, base: true, except: true } satisfies Record<
    keyof ReviewBudget,
    true
  >,
};

const PROTECT: Shape = {
  named: "the protect setting",
  keys: { paths: true, except: true, decision: true } satisfies Record<keyof ProtectionRule, true>,
};

const GRANT: Shape = {
  named: "a package opened to some zones",
  keys: { package: true, for: true } satisfies Record<keyof ZoneGrant, true>,
};

const EVERYWHERE: Readonly<Record<string, Shape>> = { zones: ZONE, boundaries: BOUNDARY, seams: SEAM, isolate: ISOLATION };

const SETTINGS: Readonly<Record<ConfigKind, Readonly<Record<string, Shape>>>> = {
  root: { ...EVERYWHERE, text: TEXT, reviewable: REVIEW, protect: PROTECT },
  member: { ...EVERYWHERE, allow: GRANT },
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const capitalised = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const strayWithin = (value: unknown, shape: Shape, at: string): string[] => {
  if (Array.isArray(value)) return value.flatMap((item, index) => strayWithin(item, shape, `${at}[${index}]`));
  if (!isRecord(value)) return [];

  const stray = Object.keys(value).filter((key) => shape.keys[key] !== true);
  const [does, accepts] = shape.plural === true ? ["do", "accept"] : ["does", "accepts"];
  const said =
    stray.length === 0
      ? []
      : [
          `sets ${named(stray)} in ${at}, which ${shape.named} ${does} not read.` +
            ` ${capitalised(shape.named)} ${accepts} ${named(Object.keys(shape.keys))}.`,
        ];
  const inner = Object.entries(shape.within ?? {}).flatMap(([key, nested]) =>
    strayWithin(value[key], nested, `${at}.${key}`),
  );
  return [...said, ...inner];
};

const strayInSettings = (config: object, kind: ConfigKind): string | null => {
  const settings = config as Readonly<Record<string, unknown>>;
  const stray = Object.entries(SETTINGS[kind]).flatMap(([key, shape]) => strayWithin(settings[key], shape, key));
  return stray.length === 0 ? null : [...stray, UNREAD].join(" ");
};

export const strayKeysIn = (config: object, kind: ConfigKind): string | null => {
  const stray = Object.keys(config).filter((key) => accepted(kind)[key] !== true);
  if (stray.length === 0) return strayInSettings(config, kind);

  const known = stray.filter((key) => accepted(other(kind))[key] === true);

  return [
    `sets ${named(stray)}, which a ${kind} configuration does not read.`,
    elsewhere(known, kind),
    ` A ${kind} configuration accepts ${named(Object.keys(accepted(kind)))}.`,
    ` ${UNREAD}`,
  ].join("");
};
