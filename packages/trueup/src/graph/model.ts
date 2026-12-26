import type { BindingKind, ImportForm, ParseFailure } from "../ports/module-record.ts";

export interface SymbolRef {
  readonly path: string;
  readonly name: string;
}

export type EdgeTarget =
  | { readonly kind: "symbol"; readonly path: string; readonly name: string }
  | { readonly kind: "namespace"; readonly path: string }
  | { readonly kind: "external"; readonly path: string | null }
  | { readonly kind: "builtin"; readonly name: string }
  | { readonly kind: "missing-export"; readonly path: string; readonly name: string }
  | { readonly kind: "ambiguous"; readonly candidates: readonly SymbolRef[] };

export interface SymbolImportEdge {
  readonly form: ImportForm;
  readonly from: string;
  readonly start: number;
  readonly specifier: string;
  readonly via: string;
  readonly imported: string;
  readonly local: string;
  readonly kind: BindingKind;
  readonly to: EdgeTarget;
}

export interface UnresolvedImport {
  readonly from: string;
  readonly specifier: string;
  readonly start: number;
  readonly reason: string;
}

export interface UnparsedFile extends ParseFailure {
  readonly path: string;
}

export interface SymbolGraph {
  readonly files: ReadonlySet<string>;
  readonly edges: readonly SymbolImportEdge[];
  readonly unresolvedImports: readonly UnresolvedImport[];
  readonly unparsedFiles: readonly UnparsedFile[];
}

export function consumersOf(graph: SymbolGraph, target: SymbolRef): readonly SymbolImportEdge[] {
  return graph.edges.filter(
    ({ form, to }) =>
      form === "import" && to.kind === "symbol" && to.path === target.path && to.name === target.name,
  );
}
