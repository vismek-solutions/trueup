import picomatch from "picomatch";
import { type Fields, isFields, isText, readFields, type Refuse } from "./fields.ts";
import type { CheckKind, Claim, Intent, Problem } from "./model.ts";
import { unfitIn } from "./unfit.ts";

export type ParsedIntent =
  | { readonly kind: "valid"; readonly intent: Intent; readonly unfit: readonly Problem[] }
  | { readonly kind: "invalid"; readonly problems: readonly Problem[] }
  | { readonly kind: "newer"; readonly format: number; readonly reads: number };

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FORMAT = 1;
const INTENT_KEYS = ["format", "intent", "goal", "about", "covers", "claims"];
const CLAIM_KEYS = ["id", "says", "check"];
const KINDS = ["test", "person"] satisfies readonly CheckKind[];

const refuseUnknownKeys = (fields: Fields, known: readonly string[], refuse: Refuse): void => {
  for (const key of Object.keys(fields)) {
    if (!known.includes(key)) refuse(`"${key}" is not a key it can hold`, `use only ${known.join(", ")}`);
  }
};

const isNewer = (format: unknown): format is number =>
  typeof format === "number" && Number.isInteger(format) && format > FORMAT;

const refuseUnknownFormat = (fields: Fields, refuse: Refuse): void => {
  if (!("format" in fields) || fields.format === FORMAT) return;
  refuse('"format" is not the number of a format', `write format: ${FORMAT}, or remove the line`);
};

const idIn = (value: unknown, key: string, refuse: Refuse): string => {
  if (isText(value) && ID.test(value)) return value;
  refuse(`"${key}" is missing or is not a plain name`, "use lower case words joined by hyphens");
  return "";
};

const sentenceIn = (value: unknown, key: string, refuse: Refuse): string => {
  if (isText(value)) return value.trim();
  refuse(`"${key}" is missing or empty`, "write one sentence");
  return "";
};

const aboutIn = (value: unknown, refuse: Refuse): string | undefined => {
  if (value === undefined) return undefined;
  if (isText(value)) return value.trim();
  refuse('"about" is empty', "describe the feature in a few sentences, or remove the key");
  return undefined;
};

const checkIn = (value: unknown, refuse: Refuse): CheckKind => {
  const named = KINDS.find((kind) => kind === value);
  if (named !== undefined) return named;

  const said = value === undefined ? "it names no kind of check" : `it names the check ${JSON.stringify(value)}`;
  refuse(said, `set "check" to one of ${KINDS.join(", ")}`);
  return "test";
};

const claimIn = (value: unknown, position: number, refuse: Refuse): Claim => {
  const fields = isFields(value) ? value : {};
  const name = isText(fields.id) ? `claim "${fields.id}"` : `claim number ${position}`;
  const about: Refuse = (says, fix) => refuse(`${name}: ${says}`, fix);

  refuseUnknownKeys(fields, CLAIM_KEYS, about);
  return {
    id: idIn(fields.id, "id", about),
    says: sentenceIn(fields.says, "says", about),
    check: checkIn(fields.check, about),
  };
};

const claimsIn = (value: unknown, refuse: Refuse): readonly Claim[] => {
  if (!Array.isArray(value) || value.length === 0) {
    refuse('"claims" holds no claim', "list at least one claim");
    return [];
  }

  const claims = value.map((entry, index) => claimIn(entry, index + 1, refuse));
  const ids = claims.map((claim) => claim.id);
  for (const id of new Set(ids.filter((one, index) => one !== "" && ids.indexOf(one) !== index))) {
    refuse(`two claims are called "${id}"`, "give each claim its own id, so a test can name one of them");
  }
  return claims;
};

const refuseTurnedAround = (patterns: readonly string[], refuse: Refuse): void => {
  if (patterns.length === 1) return;
  for (const pattern of patterns.filter((one) => picomatch.scan(one).negated)) {
    refuse(
      `"covers" lists ${pattern}, and the exclamation mark makes it take in every other file`,
      "to leave a file out, put the mark in front of round brackets, as in src/checkout/!(total).ts",
    );
  }
};

const coversIn = (value: unknown, refuse: Refuse): readonly string[] => {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isText)) {
    refuse('"covers" holds no path', "list the paths of the code this feature lives in");
    return [];
  }

  refuseTurnedAround(value, refuse);
  return value;
};

export const parseIntent = (file: string, text: string): ParsedIntent => {
  const problems: Problem[] = [];
  const refuse: Refuse = (says, fix) => {
    problems.push({ file, says, fix });
  };

  const fields = readFields(text, refuse);
  if (fields === undefined) return { kind: "invalid", problems };

  if (isNewer(fields.format)) return { kind: "newer", format: fields.format, reads: FORMAT };

  refuseUnknownFormat(fields, refuse);
  refuseUnknownKeys(fields, INTENT_KEYS, refuse);
  const intent: Intent = {
    file,
    id: idIn(fields.intent, "intent", refuse),
    goal: sentenceIn(fields.goal, "goal", refuse),
    about: aboutIn(fields.about, refuse),
    covers: coversIn(fields.covers, refuse),
    claims: claimsIn(fields.claims, refuse),
  };

  return problems.length > 0 ? { kind: "invalid", problems } : { kind: "valid", intent, unfit: unfitIn(intent) };
};
