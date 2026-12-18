import type { parseSync } from "oxc-parser";
import {
  DEFAULT,
  NAMESPACE,
  type BindingKind,
  type ExportEntry,
  type ImportBinding,
  type ImportStatement,
  type ModuleRecord,
  type ParseFailure,
} from "../../ports/module-record.ts";

type Parsed = ReturnType<typeof parseSync>;
type Module = Parsed["module"];
type ImportRecord = Module["staticImports"][number];
type DynamicRecord = Module["dynamicImports"][number];
type ExportRecord = Module["staticExports"][number]["entries"][number];

const importedNameOf = (importName: ImportRecord["entries"][number]["importName"]): string => {
  if (importName.kind === "NamespaceObject") return NAMESPACE;
  if (importName.kind === "Default") return DEFAULT;
  return importName.name ?? DEFAULT;
};

const statementOf = (statement: ImportRecord): ImportStatement => {
  const bindings: ImportBinding[] = statement.entries.map((entry) => ({
    imported: importedNameOf(entry.importName),
    local: entry.localName.value,
    kind: entry.isType ? "type" : "value",
    start: entry.localName.start,
  }));

  return { specifier: statement.moduleRequest.value, start: statement.start, bindings };
};

const QUOTED = /^(['"])([^'"]*)\1$/;
const TEMPLATE = /^`([^`$]*)`$/;

const literalIn = (raw: string): string | null => QUOTED.exec(raw)?.[2] ?? TEMPLATE.exec(raw)?.[1] ?? null;

const lazyOf = (record: DynamicRecord, text: string): ImportStatement[] => {
  const start = record.moduleRequest.start;
  const specifier = literalIn(text.slice(start, record.moduleRequest.end));
  if (specifier === null) return [];

  const binding: ImportBinding = { imported: NAMESPACE, local: "", kind: "value", start };
  return [{ specifier, start: record.start, bindings: [binding] }];
};

const exportEntryOf = (entry: ExportRecord): ExportEntry | null => {
  const kind: BindingKind = entry.isType ? "type" : "value";
  const start = entry.start;
  const request = entry.moduleRequest;
  const exported = entry.exportName.kind === "Default" ? DEFAULT : entry.exportName.name;

  if (request === null) {
    return exported === null
      ? null
      : { form: "local", exported, local: entry.localName.name ?? exported, kind, start };
  }

  if (entry.importName.kind === "AllButDefault") {
    return { form: "re-export-star", specifier: request.value, kind, start };
  }
  if (exported === null) return null;
  if (entry.importName.kind === "All") {
    return { form: "re-export-namespace", exported, specifier: request.value, kind, start };
  }

  return {
    form: "re-export-named",
    exported,
    imported: entry.importName.name ?? DEFAULT,
    specifier: request.value,
    kind,
    start,
  };
};

const failureOf = (errors: Parsed["errors"]): ParseFailure | null => {
  const first = errors.find((error) => error.severity === "Error");
  if (first === undefined) return null;
  return { message: first.message, start: first.labels[0]?.start ?? 0 };
};

export const recordOf = (
  path: string,
  text: string,
  { module, errors }: ReturnType<typeof parseSync>,
): ModuleRecord => {
  const exports = module.staticExports
    .flatMap((statement) => statement.entries.map(exportEntryOf))
    .filter((entry): entry is ExportEntry => entry !== null);

  const imports = [
    ...module.staticImports.map(statementOf),
    ...module.dynamicImports.flatMap((record) => lazyOf(record, text)),
  ].sort((left, right) => left.start - right.start);

  return { path, imports, exports, esm: module.hasModuleSyntax, failure: failureOf(errors) };
};
