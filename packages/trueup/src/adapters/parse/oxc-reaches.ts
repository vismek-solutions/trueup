import {
  NAMESPACE,
  type BindingKind,
  type ImportBinding,
  type ImportForm,
  type ImportStatement,
} from "../../ports/module-record.ts";

export interface AstNode {
  readonly type?: unknown;
  readonly [key: string]: unknown;
}

type Named = Omit<ImportBinding, "kind">;

interface Reached {
  readonly form: ImportForm;
  readonly source: unknown;
  readonly named: Named | null;
  readonly kind: BindingKind;
  readonly mayLeadNowhere?: true;
}

const nodeOf = (value: unknown): AstNode => (value ?? {}) as AstNode;

const kindOf = (value: unknown): BindingKind => (value === "type" ? "type" : "value");

const namedBy = (node: AstNode, binding: (name: string) => Omit<Named, "start">): Named | null =>
  typeof node.name === "string" && typeof node.start === "number" ? { ...binding(node.name), start: node.start } : null;

const firstNameIn = (qualifier: unknown): AstNode => {
  const node = nodeOf(qualifier);
  return node.type === "TSQualifiedName" ? firstNameIn(node.left) : node;
};

const textWrittenBy = (value: unknown): AstNode | null => {
  const node = nodeOf(value);
  if (node.type !== "TemplateLiteral") return node;

  const [only, ...others] = Array.isArray(node.quasis) ? node.quasis : [];
  return others.length === 0 ? { value: nodeOf(nodeOf(only).value).cooked, start: node.start } : null;
};

const isRequire = (callee: unknown): boolean => {
  const { type, name } = nodeOf(callee);
  return type === "Identifier" && name === "require";
};

// the parser's own list of imports and exports leaves these statements out
const UNLISTED: Readonly<Record<string, (node: AstNode) => Reached>> = {
  TSImportType: ({ source, qualifier }) => ({
    form: "import",
    source,
    named: namedBy(firstNameIn(qualifier), (imported) => ({ imported, local: "" })),
    kind: "type",
  }),
  TSImportEqualsDeclaration: ({ id, moduleReference, importKind }) => ({
    form: "import",
    source: nodeOf(moduleReference).expression,
    named: namedBy(nodeOf(id), (local) => ({ imported: NAMESPACE, local })),
    kind: kindOf(importKind),
  }),
  ExportNamedDeclaration: ({ source, specifiers, exportKind }) => ({
    form: "bare",
    source: Array.isArray(specifiers) && specifiers.length === 0 ? source : null,
    named: null,
    kind: kindOf(exportKind),
  }),
  CallExpression: ({ callee, arguments: given }) => ({
    form: "import",
    source: isRequire(callee) && Array.isArray(given) ? textWrittenBy(given[0]) : null,
    named: null,
    kind: "value",
    mayLeadNowhere: true,
  }),
};

export const unlistedReachOf = (node: AstNode, type: string): ImportStatement | null => {
  const reached = UNLISTED[type]?.(node);
  if (reached === undefined || typeof node.start !== "number") return null;

  const { value: specifier, start } = nodeOf(reached.source);
  if (typeof specifier !== "string" || typeof start !== "number") return null;

  const { form, kind, named, mayLeadNowhere } = reached;
  const binding = { ...(named ?? { imported: NAMESPACE, local: "", start }), kind };
  return { form, specifier, start: node.start, bindings: [binding], mayLeadNowhere };
};
