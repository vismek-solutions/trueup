import { parseSync } from "oxc-parser";
import { LITERAL_PARTS } from "./oxc-literal.ts";
import type { AstNode } from "./oxc-reaches.ts";

/** A place in the default export whose value is not written out there. */
export interface Calculated {
  /** The top key it stands under, or null when it stands under none. */
  readonly key: string | null;
  readonly form: "import" | "import-call" | "other";
  readonly start: number;
}

interface Names {
  readonly constants: ReadonlyMap<string, unknown>;
  readonly imported: ReadonlySet<string>;
}

interface Place {
  readonly key: string | null;
  readonly following: readonly string[];
}

const nodesIn = (value: unknown): readonly AstNode[] => (Array.isArray(value) ? value : []);

const nameOf = (value: unknown): string => String((value as AstNode | null)?.name);

const PARTS: typeof LITERAL_PARTS = {
  ...LITERAL_PARTS,
  SpreadElement: ({ argument }) => [argument],
  LogicalExpression: ({ left, right }) => [left, right],
  ConditionalExpression: ({ test, consequent, alternate }) => [test, consequent, alternate],
  MemberExpression: ({ object, computed, property }) => (computed === true ? [object, property] : [object]),
};

const constantsIn = (statement: AstNode): readonly (readonly [string, unknown])[] => {
  if (statement.type === "ExportNamedDeclaration") return nodesIn([statement.declaration ?? {}]).flatMap(constantsIn);
  if (statement.type !== "VariableDeclaration" || statement.kind !== "const") return [];
  return nodesIn(statement.declarations).map(({ id, init }) => [nameOf(id), init]);
};

const namesIn = (statements: readonly AstNode[]): Names => ({
  constants: new Map(statements.flatMap(constantsIn)),
  imported: new Set(
    statements
      .filter(({ type }) => type === "ImportDeclaration")
      .flatMap(({ specifiers }) => nodesIn(specifiers).map(({ local }) => nameOf(local))),
  ),
});

const keyOf = ({ type, computed, key }: AstNode): string | null => {
  if (type !== "Property" || computed === true) return null;
  const { name, value } = key as AstNode;
  return String(name ?? value);
};

type Visit = (node: AstNode, place: Place) => readonly Calculated[];

const at = (node: AstNode, { key }: Place, form: Calculated["form"]): Calculated => ({
  key,
  form,
  start: Number(node.start),
});

const calculatedWith = ({ constants, imported }: Names): Visit => {
  const named: Visit = (node, place) => {
    const name = nameOf(node);
    if (name === "undefined") return [];
    if (imported.has(name)) return [at(node, place, "import")];
    if (!constants.has(name) || place.following.includes(name)) return [at(node, place, "other")];
    return visit(constants.get(name) as AstNode, { ...place, following: [...place.following, name] });
  };

  const called: Visit = (node, place) => {
    const [callee, ...rest] = visit(node.callee as AstNode, place);
    const fromImport = callee?.form === "import" && rest.length === 0;
    return [
      at(node, place, fromImport ? "import-call" : "other"),
      ...nodesIn(node.arguments).flatMap((argument) => visit(argument, place)),
    ];
  };

  const composed: Visit = (node, place) => {
    const parts = node.regex === undefined ? PARTS[String(node.type)]?.(node) : undefined;
    if (parts === undefined) return [at(node, place, "other")];

    const inner = { ...place, key: place.key ?? keyOf(node) };
    return parts.flatMap((part) => visit(part as AstNode, inner));
  };

  const visitors: Readonly<Record<string, Visit>> = { Identifier: named, CallExpression: called };
  const visit: Visit = (node, place) => (visitors[String(node.type)] ?? composed)(node, place);
  return visit;
};

export const calculatedIn = (path: string, text: string): readonly Calculated[] => {
  const statements = nodesIn(parseSync(path, text).program.body);
  const exported = statements.find(({ type }) => type === "ExportDefaultDeclaration");
  if (exported === undefined) return [{ key: null, form: "other", start: 0 }];

  return calculatedWith(namesIn(statements))(exported.declaration as AstNode, { key: null, following: [] });
};
