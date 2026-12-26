export interface Section {
  readonly anchor: string;
  readonly level: number;
  readonly text: string;
}

export interface ExplainedClaim {
  readonly name: string;
  readonly anchor: string;
}

export interface Page {
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly claims: readonly ExplainedClaim[];
  readonly sections: readonly Section[];
}

export const WHOLE_PAGE = "";

const FENCE = "---";

const unquoted = (value: string): string =>
  value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;

const fieldIn = (head: readonly string[], name: string): string => {
  const found = head.find((line) => line.startsWith(`${name}: `));
  return found === undefined ? "" : unquoted(found.slice(name.length + 2).trim());
};

const ITEM = /^\s+-\s+(.+)$/;

const listIn = (head: readonly string[], name: string): readonly string[] => {
  const start = head.indexOf(`${name}:`);
  if (start === -1) return [];

  const items: string[] = [];
  for (const line of head.slice(start + 1)) {
    const item = ITEM.exec(line)?.[1];
    if (item === undefined) break;
    items.push(unquoted(item.trim()));
  }
  return items;
};

const explainedClaim = (item: string): ExplainedClaim => {
  const [name = item, anchor = WHOLE_PAGE] = item.split("#");
  return { name, anchor };
};

const HEADING = /^(#{2,6}) (.+)$/;

const CODE_MARK = /^\s*(`{3,}|~{3,})/;

const anchorOf = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replaceAll(" ", "-");

const codeMarkAfter = (line: string, open: string | null): string | null => {
  const mark = CODE_MARK.exec(line)?.[1];
  if (mark === undefined) return open;
  if (open === null) return mark;
  return mark.startsWith(open) ? null : open;
};

const sectionsIn = (lines: readonly string[]): readonly Section[] => {
  const found = [{ anchor: WHOLE_PAGE, level: 1, lines: [] as string[] }];
  let codeMark: string | null = null;

  for (const line of lines) {
    codeMark = codeMarkAfter(line, codeMark);
    const [, marks, title] = (codeMark === null && HEADING.exec(line)) || [];
    if (marks !== undefined && title !== undefined) {
      found.push({ anchor: anchorOf(title), level: marks.length, lines: [] });
    }
    found.at(-1)?.lines.push(line);
  }

  return found.map(({ anchor, level, lines: own }) => ({ anchor, level, text: own.join("\n").trim() }));
};

export const pageFrom = (key: string, source: string): Page => {
  const lines = source.split("\n");
  const closed = lines[0] === FENCE ? lines.indexOf(FENCE, 1) : -1;
  const head = closed === -1 ? [] : lines.slice(1, closed);

  return {
    key,
    title: fieldIn(head, "title"),
    description: fieldIn(head, "description"),
    claims: listIn(head, "claims").map(explainedClaim),
    sections: sectionsIn(lines.slice(closed + 1)),
  };
};
