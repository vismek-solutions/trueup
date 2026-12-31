import { isMap, isNode, isScalar, isSeq, type LineCounter } from "yaml";
import { keyIn } from "./place.ts";

export type LineOf = (at: string) => number | undefined;

const holderOf = (at: string): string => at.slice(0, Math.max(at.lastIndexOf("."), at.lastIndexOf("["), 0));

const linesIn = (contents: unknown, counter: LineCounter): ReadonlyMap<string, number> => {
  const lines = new Map<string, number>();

  const note = (named: unknown, held: unknown, at: string): void => {
    if (isNode(named) && named.range && !lines.has(at)) lines.set(at, counter.linePos(named.range[0]).line);
    lookInto(held, at);
  };

  const lookInto = (node: unknown, at: string): void => {
    if (isSeq(node)) {
      for (const [index, item] of node.items.entries()) note(item, item, `${at}[${index}]`);
    }
    if (!isMap(node)) return;
    for (const { key, value } of node.items) {
      if (isScalar(key)) note(key, value, keyIn(at, String(key.value)));
    }
  };

  lookInto(contents, "");
  return lines;
};

/** Finds the line of a key, or of the entry that lacks it. Reads the whole file once, when it is first asked. */
export const lineFinder = (contents: unknown, counter: LineCounter): LineOf => {
  let lines: ReadonlyMap<string, number> | undefined;
  return (at) => {
    lines ??= linesIn(contents, counter);
    return lines.get(at) ?? lines.get(holderOf(at));
  };
};
