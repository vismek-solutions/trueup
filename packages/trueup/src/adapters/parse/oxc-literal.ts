import type { AstNode } from "./oxc-reaches.ts";

export type PartsOf = (node: AstNode) => readonly unknown[];

const wrapped: PartsOf = ({ expression }) => [expression];

const listed = (nodes: unknown): readonly unknown[] => (Array.isArray(nodes) ? nodes : []);

export const LITERAL_PARTS: Readonly<Record<string, PartsOf>> = {
  Literal: () => [],
  TemplateLiteral: ({ expressions }) => listed(expressions),
  // a hole in an array has no node
  ArrayExpression: ({ elements }) => listed(elements).filter((element) => element !== null),
  ObjectExpression: ({ properties }) => listed(properties),
  Property: ({ computed, key, value }) => (computed === true ? [key, value] : [value]),
  UnaryExpression: ({ argument }) => [argument],
  BinaryExpression: ({ left, right }) => [left, right],
  ParenthesizedExpression: wrapped,
  TSAsExpression: wrapped,
  TSSatisfiesExpression: wrapped,
};

export const isWrittenOut = (value: unknown): boolean => {
  if (value === null || typeof value !== "object") return false;

  const node = value as AstNode;
  if (typeof node.type !== "string" || node.regex !== undefined) return false;

  return LITERAL_PARTS[node.type]?.(node).every(isWrittenOut) ?? false;
};
