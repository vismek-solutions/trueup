import { parseSync } from "oxc-parser";
import type {
  Declaration,
  Mention,
  ParseModule,
  ParseSource,
  ParseSources,
} from "../../ports/module-record.ts";
import { commentsOf } from "../text/comments.ts";
import { recordOf } from "./oxc-record.ts";

interface AstNode {
  readonly type?: unknown;
  readonly [key: string]: unknown;
}

const SKIPPED_SUBTREES = new Set(["ImportDeclaration", "ExportAllDeclaration", "TSImportType"]);
const POSITION_KEYS = new Set(["type", "start", "end"]);

const ONLY_CHILD: Readonly<Record<string, string>> = {
  ExportNamedDeclaration: "declaration",
  ExportDefaultDeclaration: "declaration",
  ImportExpression: "options",
};

const mentionOf = (current: AstNode, type: string | null): Mention | null => {
  if (typeof current.start !== "number") return null;

  if (type === "Identifier" || type === "JSXIdentifier") {
    return typeof current.name === "string"
      ? { text: current.name, form: "name", start: current.start }
      : null;
  }
  if (type === "Literal") {
    return typeof current.value === "string"
      ? { text: current.value, form: "string", start: current.start }
      : null;
  }

  return null;
};

type Visit = (node: unknown) => void;

const descend = (current: AstNode, type: string | null, visit: Visit): void => {
  const only = type === null ? undefined : ONLY_CHILD[type];
  if (only !== undefined) {
    visit(current[only]);
    return;
  }

  for (const key of Object.keys(current)) {
    if (!POSITION_KEYS.has(key)) visit(current[key]);
  }
};

const collectMentions = (program: unknown): Mention[] => {
  const mentions: Mention[] = [];

  const visit: Visit = (node) => {
    if (node === null || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }

    const current = node as AstNode;
    const type = typeof current.type === "string" ? current.type : null;
    if (type !== null && SKIPPED_SUBTREES.has(type)) return;

    const mention = mentionOf(current, type);
    if (mention !== null) mentions.push(mention);

    descend(current, type, visit);
  };

  visit(program);
  return mentions;
};

const NAMED_DECLARATIONS = new Set([
  "FunctionDeclaration",
  "ClassDeclaration",
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "TSEnumDeclaration",
  "TSModuleDeclaration",
]);

const TYPE_ONLY_DECLARATIONS = new Set(["TSTypeAliasDeclaration", "TSInterfaceDeclaration"]);

const spanOf = (node: AstNode): { start: number; end: number } | null =>
  typeof node.start === "number" && typeof node.end === "number"
    ? { start: node.start, end: node.end }
    : null;

const identifierOf = (node: AstNode): AstNode | null => {
  const id = node.id as AstNode | null | undefined;
  return id !== null && id !== undefined && typeof id.name === "string" ? id : null;
};

const bodyAfterName = (node: AstNode, id: AstNode, text: string): string | null => {
  const span = spanOf(node);
  const from = typeof id.end === "number" ? id.end : null;
  return span === null || from === null ? null : text.slice(from, span.end);
};

const namedOf = (node: AstNode, text: string): Declaration | null => {
  const id = identifierOf(node);
  if (id === null) return null;

  const body = bodyAfterName(node, id, text);
  const span = spanOf(node);
  if (body === null || span === null) return null;
  const kind = TYPE_ONLY_DECLARATIONS.has(node.type as string) ? "type" : "value";
  return { name: id.name as string, kind, text: body, start: span.start, end: span.end };
};

const unwrapped = (node: AstNode): AstNode => {
  if (node.type !== "ExportNamedDeclaration" && node.type !== "ExportDefaultDeclaration") return node;
  const inner = node.declaration as AstNode | null | undefined;
  return inner === null || inner === undefined ? node : inner;
};

const declarationsOf = (raw: AstNode, text: string, into: Declaration[]): void => {
  const node = unwrapped(raw);
  const type = typeof node.type === "string" ? node.type : null;
  if (type === null) return;

  if (type === "VariableDeclaration") {
    for (const entry of (node.declarations ?? []) as AstNode[]) {
      const found = namedOf(entry, text);
      if (found !== null) into.push(found);
    }
    return;
  }

  if (!NAMED_DECLARATIONS.has(type)) return;
  const found = namedOf(node, text);
  if (found !== null) into.push(found);
};

const collectDeclarations = (body: readonly AstNode[], text: string): Declaration[] => {
  const found: Declaration[] = [];
  for (const node of body) declarationsOf(node, text, found);
  return found;
};

export const parseModule: ParseModule = (path, text) => recordOf(path, text, parseSync(path, text));

const parseSource: ParseSource = (path, text) => {
  const parsed = parseSync(path, text);
  const program = parsed.program;

  return {
    record: recordOf(path, text, parsed),
    mentions: collectMentions(program),
    declarations: collectDeclarations(program.body as unknown as AstNode[], text),
    comments: commentsOf(parsed.comments, text),
  };
};

export const parseEach: ParseSources = (sources) =>
  new Map([...sources].map(([path, text]) => [path, parseSource(path, text)]));
