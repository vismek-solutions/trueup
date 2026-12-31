import { isAlias, isNode, isScalar, LineCounter, parseDocument, visit, type YAMLError } from "yaml";
import { type LineOf, lineFinder } from "./lines.ts";
import { unclosedIn } from "./unclosed.ts";

export interface Problem {
  readonly file: string;
  /** Counted from 1. Left out when no line holds the problem, such as a key that is missing at the top. */
  readonly line?: number;
  readonly says: string;
  readonly fix: string;
}

export type Fields = Record<string, unknown>;
/** The last text names the key it is about, as in `zones[0].patterns`. */
export type Refuse = (says: string, fix: string, at?: string) => void;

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

type Document = ReturnType<typeof parseDocument>;
type Position = ReturnType<LineCounter["linePos"]>;

interface Fault {
  readonly message: string;
  readonly line: number | undefined;
  readonly fix: string;
}

const CORRECT = "correct the line it names";
const QUOTES = "put quotes around a text that starts with a sign such as * or !";

const faultOf = ({ message, linePos }: YAMLError, fix: string): Fault => ({ message, line: linePos?.[0].line, fix });

const faultAt = ({ line, col }: Position, message: string, fix: string): Fault => ({
  message: `${message} at line ${line}, column ${col}`,
  line,
  fix,
});

const closeWith = (closing: string): string =>
  closing === "]" || closing === "}"
    ? `close it with a ${closing}, and indent every line in between`
    : `close it with a ${closing}`;

// the library reports a missing closing sign where it stopped, often lines after the mistake
const syntaxFaultsIn = (document: Document, lines: LineCounter): readonly Fault[] => {
  const stops = new Set(document.errors.map(({ pos }) => pos[0]));
  const unclosed = unclosedIn(document).filter(({ to }) => stops.has(to));
  const explained = new Set(unclosed.map(({ to }) => to));

  return [
    ...unclosed.map(({ opening, closing, from }) =>
      faultAt(lines.linePos(from), `nothing closes the ${opening}`, closeWith(closing)),
    ),
    ...document.errors.filter(({ pos }) => !explained.has(pos[0])).map((error) => faultOf(error, CORRECT)),
  ];
};

// the library compares each key with every earlier one, which takes seconds for a long text
const repeatedKeysIn = (document: Document, lines: LineCounter): readonly Fault[] => {
  const repeated: Fault[] = [];
  visit(document, {
    Map: (_, { items }) => {
      const seen = new Set<unknown>();
      for (const { key } of items) {
        if (!isScalar(key)) continue;
        if (seen.has(key.value)) {
          repeated.push(faultAt(lines.linePos(key.range?.[0] ?? 0), "Map keys must be unique", CORRECT));
        }
        seen.add(key.value);
      }
    },
  });
  return repeated;
};

const unknownAliasesIn = (document: Document, lines: LineCounter): readonly Fault[] => {
  const anchors = new Set<string>();
  const unknown: Fault[] = [];
  visit(document, (_, node) => {
    if (isAlias(node)) {
      if (anchors.has(node.source)) return;
      unknown.push(faultAt(lines.linePos(node.range?.[0] ?? 0), `Unresolved alias *${node.source}`, QUOTES));
    } else if (isNode(node) && node.anchor !== undefined) {
      anchors.add(node.anchor);
    }
  });
  return unknown;
};

type ReadFields =
  | { readonly fields: Fields; readonly lineOf: LineOf }
  | { readonly fields: undefined; readonly faults: readonly Fault[] };

const readFields = ({ text, strict = false }: Source): ReadFields => {
  const lines = new LineCounter();
  const document = parseDocument(text, { uniqueKeys: false, lineCounter: lines, keepSourceTokens: true });

  const faults = [
    ...syntaxFaultsIn(document, lines),
    ...repeatedKeysIn(document, lines),
    ...(strict ? document.warnings.map((warning) => faultOf(warning, QUOTES)) : []),
    ...unknownAliasesIn(document, lines),
  ];
  if (faults.length > 0) return { fields: undefined, faults };

  try {
    const written: unknown = document.toJS();
    return { fields: isFields(written) ? written : {}, lineOf: lineFinder(document.contents, lines) };
  } catch (failure) {
    return { fields: undefined, faults: [{ message: (failure as Error).message, line: undefined, fix: QUOTES }] };
  }
};

const isFormat = (format: unknown): format is number =>
  typeof format === "number" && Number.isInteger(format) && format >= 1;

const invalidYaml = (message: string): string => `it is not valid YAML: ${message.replace(/:?\n.*/s, "")}`;

export type Parsed<Value> = { readonly kind: "valid"; readonly value: Value } | Unread;

/** Hands on every key but the format, which it has judged already. */
export const parseWritten = <Value>(
  source: Source,
  valueIn: (fields: Fields, refuse: Refuse) => Value,
): Parsed<Value> => {
  const { file, reads } = source;
  const problemAt = (line: number | undefined, says: string, fix: string): Problem =>
    line === undefined ? { file, says, fix } : { file, line, says, fix };

  const read = readFields(source);
  if (read.fields === undefined) {
    const problems = read.faults.map(({ message, line, fix }) => problemAt(line, invalidYaml(message), fix));
    return { kind: "invalid", problems };
  }

  const { fields, lineOf } = read;
  const problems: Problem[] = [];
  const refuse: Refuse = (says, fix, at) => {
    problems.push(problemAt(at === undefined ? undefined : lineOf(at), says, fix));
  };
  const settled = (judged: Fields): Parsed<Value> => {
    const value = valueIn(judged, refuse);
    return problems.length > 0 ? { kind: "invalid", problems } : { kind: "valid", value };
  };

  if (reads === undefined) return settled(fields);

  const { format = 1, ...rest } = fields;
  if (!isFormat(format)) {
    refuse('"format" is not the number of a format', `write format: ${reads}, or remove the line`, "format");
    return settled(rest);
  }
  return format > reads ? { kind: "newer", format, reads } : settled(rest);
};
