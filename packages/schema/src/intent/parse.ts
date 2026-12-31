import picomatch from "picomatch";
import { keyIn } from "../shared/place.ts";
import {
  type Fields,
  isFields,
  isText,
  parseWritten,
  type Problem,
  type Refuse,
  type Unread,
} from "../shared/written.ts";
import type { CheckKind, Claim, Intent } from "./model.ts";
import { unfitIn } from "./unfit.ts";

export type ParsedIntent =
  | { readonly kind: "valid"; readonly intent: Intent; readonly unfit: readonly Problem[] }
  | Unread;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FORMAT = 1;
const INTENT_KEYS = ["format", "intent", "goal", "about", "covers", "claims"];
const CLAIM_KEYS = ["id", "says", "check"];
const KINDS = ["test", "person"] satisfies readonly CheckKind[];

const refuseUnknownKeys = (fields: Fields, known: readonly string[], refuse: Refuse): void => {
  for (const key of Object.keys(fields)) {
    if (!known.includes(key)) refuse(`"${key}" is not a key it can hold`, `use only ${known.join(", ")}`, key);
  }
};

const idIn = (value: unknown, key: string, refuse: Refuse): string => {
  if (isText(value) && ID.test(value)) return value;
  refuse(`"${key}" is missing or is not a plain name`, "use lower case words joined by hyphens", key);
  return "";
};

const sentenceIn = (value: unknown, key: string, refuse: Refuse): string => {
  if (isText(value)) return value.trim();
  refuse(`"${key}" is missing or empty`, "write one sentence", key);
  return "";
};

const aboutIn = (value: unknown, refuse: Refuse): string | undefined => {
  if (value === undefined) return undefined;
  if (isText(value)) return value.trim();
  refuse('"about" is empty', "describe the feature in a few sentences, or remove the key", "about");
  return undefined;
};

const checkIn = (value: unknown, refuse: Refuse): CheckKind => {
  const named = KINDS.find((kind) => kind === value);
  if (named !== undefined) return named;

  const said = value === undefined ? "it names no kind of check" : `it names the check ${JSON.stringify(value)}`;
  refuse(said, `set "check" to one of ${KINDS.join(", ")}`, "check");
  return "test";
};

const claimIn = (value: unknown, index: number, refuse: Refuse): Claim => {
  const fields = isFields(value) ? value : {};
  const name = isText(fields.id) ? `claim "${fields.id}"` : `claim number ${index + 1}`;
  const about: Refuse = (says, fix, key = "") => refuse(`${name}: ${says}`, fix, keyIn(`claims[${index}]`, key));

  refuseUnknownKeys(fields, CLAIM_KEYS, about);
  return {
    id: idIn(fields.id, "id", about),
    says: sentenceIn(fields.says, "says", about),
    check: checkIn(fields.check, about),
  };
};

const claimsIn = (value: unknown, refuse: Refuse): readonly Claim[] => {
  if (!Array.isArray(value) || value.length === 0) {
    refuse('"claims" holds no claim', "list at least one claim", "claims");
    return [];
  }

  const claims = value.map((entry, index) => claimIn(entry, index, refuse));
  const ids = claims.map((claim) => claim.id);
  for (const id of new Set(ids.filter((one, index) => one !== "" && ids.indexOf(one) !== index))) {
    const again = `claims[${ids.lastIndexOf(id)}].id`;
    refuse(`two claims are called "${id}"`, "give each claim its own id, so a test can name one of them", again);
  }
  return claims;
};

const refuseTurnedAround = (patterns: readonly string[], refuse: Refuse): void => {
  if (patterns.length === 1) return;
  for (const [index, pattern] of patterns.entries()) {
    if (!picomatch.scan(pattern).negated) continue;
    refuse(
      `"covers" lists ${pattern}, and the exclamation mark makes it take in every other file`,
      "to leave a file out, put the mark in front of round brackets, as in src/checkout/!(total).ts",
      `covers[${index}]`,
    );
  }
};

const coversIn = (value: unknown, refuse: Refuse): readonly string[] => {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isText)) {
    refuse('"covers" holds no path', "list the paths of the code this feature lives in", "covers");
    return [];
  }

  refuseTurnedAround(value, refuse);
  return value;
};

const intentIn = (file: string, fields: Fields, refuse: Refuse): Intent => {
  refuseUnknownKeys(fields, INTENT_KEYS, refuse);
  return {
    file,
    id: idIn(fields.intent, "intent", refuse),
    goal: sentenceIn(fields.goal, "goal", refuse),
    about: aboutIn(fields.about, refuse),
    covers: coversIn(fields.covers, refuse),
    claims: claimsIn(fields.claims, refuse),
  };
};

export const parseIntent = (file: string, text: string): ParsedIntent => {
  const parsed = parseWritten({ file, text, reads: FORMAT }, (fields, refuse) => intentIn(file, fields, refuse));
  if (parsed.kind !== "valid") return parsed;
  return { kind: "valid", intent: parsed.value, unfit: unfitIn(parsed.value) };
};
