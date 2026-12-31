import { parseDocument } from "yaml";

export interface Problem {
  readonly file: string;
  readonly says: string;
  readonly fix: string;
}

export type Fields = Record<string, unknown>;
export type Refuse = (says: string, fix: string) => void;

export const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

export type Unread =
  | { readonly kind: "invalid"; readonly problems: readonly Problem[] }
  | { readonly kind: "newer"; readonly format: number; readonly reads: number };

export interface Source {
  readonly file: string;
  readonly text: string;
  /** The newest format this version knows. Left out for a file in which `format` is a key like any other. */
  readonly reads?: number | undefined;
  /** Refuses also what YAML only warns about, such as a pattern read as a tag. */
  readonly strict?: boolean | undefined;
}

const QUOTES = "put quotes around a text that starts with a sign such as * or !";

const readFields = ({ text, strict = false }: Source, refuse: Refuse): Fields | undefined => {
  const document = parseDocument(text);
  const refuseFor = ({ message }: Error, fix: string): void =>
    refuse(`it is not valid YAML: ${message.replace(/:?\n.*/s, "")}`, fix);

  for (const fault of document.errors) refuseFor(fault, "correct the line it names");
  const doubts = strict ? document.warnings : [];
  for (const doubt of doubts) refuseFor(doubt, QUOTES);
  if (document.errors.length + doubts.length > 0) return undefined;

  try {
    const written: unknown = document.toJS();
    return isFields(written) ? written : {};
  } catch (failure) {
    refuseFor(failure as Error, QUOTES);
    return undefined;
  }
};

const isFormat = (format: unknown): format is number =>
  typeof format === "number" && Number.isInteger(format) && format >= 1;

export type Parsed<Value> = { readonly kind: "valid"; readonly value: Value } | Unread;

/** Hands on every key but the format, which it has judged already. */
export const parseWritten = <Value>(
  source: Source,
  valueIn: (fields: Fields, refuse: Refuse) => Value,
): Parsed<Value> => {
  const problems: Problem[] = [];
  const refuse: Refuse = (says, fix) => {
    problems.push({ file: source.file, says, fix });
  };
  const settled = (judged: Fields): Parsed<Value> => {
    const value = valueIn(judged, refuse);
    return problems.length > 0 ? { kind: "invalid", problems } : { kind: "valid", value };
  };

  const fields = readFields(source, refuse);
  if (fields === undefined) return { kind: "invalid", problems };

  const { reads } = source;
  if (reads === undefined) return settled(fields);

  const { format = 1, ...rest } = fields;
  if (!isFormat(format)) {
    refuse('"format" is not the number of a format', `write format: ${reads}, or remove the line`);
    return settled(rest);
  }
  return format > reads ? { kind: "newer", format, reads } : settled(rest);
};
