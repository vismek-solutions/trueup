import { parseDocument } from "yaml";
import type { CheckKind, Claim, Intent, Problem } from "./model.ts";

type Fields = Record<string, unknown>;
type Refuse = (says: string, fix: string) => void;

export type ParsedIntent =
  | { readonly kind: "valid"; readonly intent: Intent }
  | { readonly kind: "invalid"; readonly problems: readonly Problem[] };

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INTENT_KEYS = ["intent", "goal", "covers", "claims"];
const CLAIM_KEYS = ["id", "says", "check"];
const KINDS = ["test", "person"] satisfies readonly CheckKind[];

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

const refuseUnknownKeys = (fields: Fields, known: readonly string[], refuse: Refuse): void => {
  for (const key of Object.keys(fields)) {
    if (!known.includes(key)) refuse(`"${key}" is not a key it can hold`, `use only ${known.join(", ")}`);
  }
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

const coversIn = (value: unknown, refuse: Refuse): readonly string[] => {
  if (Array.isArray(value) && value.length > 0 && value.every(isText)) return value;
  refuse('"covers" holds no path', "list the paths of the code this feature lives in");
  return [];
};

export const parseIntent = (file: string, text: string): ParsedIntent => {
  const problems: Problem[] = [];
  const refuse: Refuse = (says, fix) => {
    problems.push({ file, says, fix });
  };

  const document = parseDocument(text);
  for (const { message } of document.errors) {
    refuse(`it is not valid YAML: ${message.split("\n")[0]}`, "correct the line it names");
  }
  if (problems.length > 0) return { kind: "invalid", problems };

  const written: unknown = document.toJS();
  const fields = isFields(written) ? written : {};
  refuseUnknownKeys(fields, INTENT_KEYS, refuse);
  const intent: Intent = {
    file,
    id: idIn(fields.intent, "intent", refuse),
    goal: sentenceIn(fields.goal, "goal", refuse),
    covers: coversIn(fields.covers, refuse),
    claims: claimsIn(fields.claims, refuse),
  };

  return problems.length > 0 ? { kind: "invalid", problems } : { kind: "valid", intent };
};
