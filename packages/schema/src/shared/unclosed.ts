import { type CST, type Document, isNode, type Node, visit } from "yaml";

export interface Unclosed {
  readonly opening: string;
  readonly closing: string;
  readonly from: number;
  /** Where the reader stopped looking for the closing sign. */
  readonly to: number;
}

type Signs = Pick<Unclosed, "opening" | "closing">;

const CLOSING_BRACKETS = new Map([
  ["[", "]"],
  ["{", "}"],
]);

const openBracketOf = ({ start, end }: CST.FlowCollection): Signs | undefined => {
  const closing = CLOSING_BRACKETS.get(start.source);
  if (closing === undefined || end[0]?.source === closing) return undefined;
  return { opening: start.source, closing };
};

const openQuoteOf = (source: string): Signs | undefined => {
  const quote = source.charAt(0);
  if (source.length > 1 && source.endsWith(quote)) return undefined;
  return { opening: quote, closing: quote };
};

const openSignsOf = (token: CST.Token | undefined): Signs | undefined => {
  if (token?.type === "flow-collection") return openBracketOf(token);
  if (token?.type === "single-quoted-scalar" || token?.type === "double-quoted-scalar") {
    return openQuoteOf(token.source);
  }
  return undefined;
};

/** Each bracket and quote without its closing sign. The document must keep its source tokens. */
export const unclosedIn = (document: Document<Node, boolean>): readonly Unclosed[] => {
  const unclosed: Unclosed[] = [];
  visit(document, (_, node) => {
    if (!isNode(node) || !node.range) return;
    const signs = openSignsOf(node.srcToken);
    if (signs !== undefined) unclosed.push({ ...signs, from: node.range[0], to: node.range[1] });
  });
  return unclosed;
};
