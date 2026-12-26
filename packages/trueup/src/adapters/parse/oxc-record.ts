import type { ParseResult } from "oxc-parser";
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

type Module = ParseResult["module"];
type ImportRecord = Module["staticImports"][number];
type DynamicRecord = Module["dynamicImports"][number];
type ExportStatement = Module["staticExports"][number];
type ExportRecord = ExportStatement["entries"][number];

const importedNameOf = (importName: ImportRecord["entries"][number]["importName"]): string => {
  if (importName.kind === "NamespaceObject") return NAMESPACE;
  if (importName.kind === "Default") return DEFAULT;
  return importName.name ?? DEFAULT;
};

const wholeModule = (start: number): ImportBinding => ({ imported: NAMESPACE, local: "", kind: "value", start });

const statementOf = ({ entries, moduleRequest, start }: ImportRecord): ImportStatement => {
  const specifier = moduleRequest.value;
  if (entries.length === 0) {
    return { form: "bare", specifier, start, bindings: [wholeModule(moduleRequest.start)] };
  }

  const bindings: ImportBinding[] = entries.map((entry) => ({
    imported: importedNameOf(entry.importName),
    local: entry.localName.value,
    kind: entry.isType ? "type" : "value",
    start: entry.localName.start,
  }));
  return { form: "import", specifier, start, bindings };
};

const passedOnBy = ({ entries, start }: ExportStatement): ImportStatement[] => {
  const request = entries[0]?.moduleRequest;
  if (request === undefined || request === null) return [];

  const bindings: ImportBinding[] = entries.map((entry) => ({
    imported: entry.importName.name ?? NAMESPACE,
    local: "",
    kind: entry.isType ? "type" : "value",
    start: entry.start,
  }));
  return [{ form: "re-export", specifier: request.value, start, bindings }];
};

const QUOTED = /^(['"])([^'"]*)\1$/;
const TEMPLATE = /^`([^`$]*)`$/;

const literalIn = (raw: string): string | null => QUOTED.exec(raw)?.[2] ?? TEMPLATE.exec(raw)?.[1] ?? null;

const lazyOf = (record: DynamicRecord, text: string): ImportStatement[] => {
  const start = record.moduleRequest.start;
  const specifier = literalIn(text.slice(start, record.moduleRequest.end));
  if (specifier === null) return [];

  return [{ form: "import", specifier, start: record.start, bindings: [wholeModule(start)] }];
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

const failureOf = (errors: ParseResult["errors"]): ParseFailure | null => {
  const first = errors.find((error) => error.severity === "Error");
  if (first === undefined) return null;
  return { message: first.message, start: first.labels[0]?.start ?? 0 };
};

export interface SyntaxRead extends Pick<ParseResult, "module" | "errors" | "program"> {
  readonly unlisted: readonly ImportStatement[];
}

const assignsItsExport = (program: ParseResult["program"]): boolean =>
  program.body.some((node) => node.type === "TSExportAssignment");

export const recordOf = (path: string, text: string, read: SyntaxRead): ModuleRecord => {
  const { module, errors, program, unlisted } = read;
  const exports = module.staticExports
    .flatMap((statement) => statement.entries.map(exportEntryOf))
    .filter((entry): entry is ExportEntry => entry !== null);

  const imports = [
    ...module.staticImports.map(statementOf),
    ...module.staticExports.flatMap(passedOnBy),
    ...module.dynamicImports.flatMap((record) => lazyOf(record, text)),
    ...unlisted,
  ].sort((left, right) => left.start - right.start);

  const esm = module.hasModuleSyntax && !assignsItsExport(program);
  return { path, imports, exports, esm, failure: failureOf(errors) };
};
