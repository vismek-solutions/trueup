import type { Passage, PassageKind, Section } from "./model.ts";
import { wordsIn } from "./sentences.ts";
import { maskedProse } from "./spans.ts";

interface Line {
  readonly text: string;
  readonly start: number;
}

type LineKind = "skip" | "heading" | "item" | "prose";

interface Marked {
  readonly kind: LineKind;
  readonly line: Line;
}

type EndsBlock = (text: string) => boolean;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,})\s*$/;
const HEADING = /^ {0,3}#{1,6} +/;
const ITEM = /^ *(?:[-*+] +|\d+[.)] +)/;
const RULE = /^ {0,3}(?:-{3,}|\*{3,}|_{3,}|={2,})\s*$/;
const SKIPPED = /^ *(?:\||>|<|\[[^\]]+\]: )/;
const BLANK = /^\s*$/;

const linesOf = (source: string): readonly Line[] => {
  const lines: Line[] = [];
  let start = 0;

  for (const text of source.split("\n")) {
    lines.push({ text, start });
    start += text.length + 1;
  }

  return lines;
};

const bodyFrom = (lines: readonly Line[]): number => {
  const [first] = lines;
  if (first === undefined || first.text.trim() !== "---") return 0;

  const closing = lines.slice(1).find((line) => line.text.trim() === "---");
  return closing === undefined ? 0 : closing.start + closing.text.length + 1;
};

const kindOf = (text: string): LineKind => {
  if (FENCE.test(text) || BLANK.test(text) || RULE.test(text) || SKIPPED.test(text)) return "skip";
  if (HEADING.test(text)) return "heading";
  return ITEM.test(text) ? "item" : "prose";
};

const markerIn = (kind: "heading" | "item", text: string): number =>
  (kind === "heading" ? HEADING.exec(text) : ITEM.exec(text))?.[0].length ?? 0;

const opensComment = (text: string): boolean => {
  if (!text.includes("<!--")) return false;

  const masked = maskedProse(text);
  const at = masked.lastIndexOf("<!--");
  return at !== -1 && !masked.slice(at).includes("-->");
};

const endsComment: EndsBlock = (text) => text.includes("-->");

// only the same mark, at least as long, closes a fence, so a block can show another one inside it
const endsFence = (opening: string): EndsBlock => {
  return (text) => CLOSING_FENCE.exec(text)?.[1]?.startsWith(opening) ?? false;
};

const blockOpenedBy = (text: string): EndsBlock | undefined => {
  const fence = FENCE.exec(text)?.[1];
  if (fence !== undefined) return endsFence(fence);
  return opensComment(text) ? endsComment : undefined;
};

const markedLines = (lines: readonly Line[]): readonly Marked[] => {
  const body = bodyFrom(lines);
  const marked: Marked[] = [];
  let endsHere: EndsBlock | undefined;

  for (const line of lines) {
    if (line.start < body) continue;

    if (endsHere === undefined) {
      endsHere = blockOpenedBy(line.text);
      marked.push({ kind: kindOf(line.text), line });
      continue;
    }

    if (endsHere(line.text)) endsHere = undefined;
    marked.push({ kind: "skip", line });
  }

  return marked;
};

const TABLE = /^ *\|/;

const showsSomething = (text: string): boolean => FENCE.test(text) || TABLE.test(text);

export function sectionsIn(source: string): readonly Section[] {
  const sections: Section[] = [];
  let open = { start: 0, words: 0, shows: false };

  for (const { kind, line } of markedLines(linesOf(source))) {
    if (kind === "heading") {
      sections.push(open);
      open = { start: line.start, words: 0, shows: false };
    } else if (kind === "item" || showsSomething(line.text)) {
      open.shows = true;
    } else if (kind === "prose") {
      open.words += wordsIn(line.text).length;
    }
  }

  sections.push(open);
  return sections;
}

// every passage is a contiguous slice, so an index into its text plus its start is a source offset
export function passagesIn(source: string): readonly Passage[] {
  const passages: Passage[] = [];
  let openKind: PassageKind = "paragraph";
  let openStart = -1;
  let openEnd = -1;

  const close = (): void => {
    if (openStart < 0) return;
    passages.push({ kind: openKind, text: source.slice(openStart, openEnd), start: openStart });
    openStart = -1;
  };

  const open = (kind: PassageKind, start: number, end: number): void => {
    openKind = kind;
    openStart = start;
    openEnd = end;
  };

  for (const { kind, line } of markedLines(linesOf(source))) {
    const end = line.start + line.text.length;

    if (kind === "prose") {
      if (openStart < 0) open("paragraph", line.start, end);
      openEnd = end;
      continue;
    }

    close();
    if (kind === "skip") continue;

    const start = line.start + markerIn(kind, line.text);
    if (kind === "item") open("item", start, end);
    else passages.push({ kind, text: source.slice(start, end), start });
  }

  close();
  return passages;
}
