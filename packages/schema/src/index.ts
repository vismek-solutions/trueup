export type { CheckKind, Claim, Intent, Problem, Term } from "./intent/model.ts";
export { type ParsedIntent, parseIntent } from "./intent/parse.ts";
export { MISNAMED_TERMS, MISNAMED_TERMS_FILE, parseTerms, TERMS_FILE, type WrittenTerms } from "./intent/terms.ts";
export { unfitIn } from "./intent/unfit.ts";
