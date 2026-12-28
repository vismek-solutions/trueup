// raise the number whenever a field below changes its meaning, so older results are refused
export const FORMAT = "trueup-intents/2";

export type Sources = Readonly<Record<string, string>>;

export interface RecordedTest {
  readonly title: string;
  readonly state: "passed" | "failed" | "skipped" | "pending";
  readonly expectedFailure: boolean;
  readonly retries: number;
  readonly hookErrors: number;
  // undefined when no worker noted it, as in a type test
  readonly requiresAssertions: boolean | undefined;
}

export interface RecordedFile {
  readonly file: string;
  readonly loaded: boolean;
  readonly tests: readonly RecordedTest[];
}

export interface Results {
  readonly format: typeof FORMAT;
  readonly interrupted: boolean;
  readonly unhandledErrors: number;
  readonly sources: Sources;
  readonly files: readonly RecordedFile[];
}

export interface Refusal {
  readonly says: string;
  readonly fix: string;
}

export type ReadResults =
  | { readonly kind: "usable"; readonly results: Results }
  | { readonly kind: "refused"; readonly refusal: Refusal };

const RUN_AGAIN = "run the tests again with the trueup-intents reporter";

const REFUSALS: readonly (Refusal & { readonly when: (results: Results) => boolean })[] = [
  {
    when: ({ interrupted }) => interrupted,
    says: "the test run was stopped before it finished",
    fix: RUN_AGAIN,
  },
  {
    when: ({ unhandledErrors }) => unhandledErrors > 0,
    says: "the test run had errors outside any test, so a pass in it cannot be trusted",
    fix: "correct the unhandled errors Vitest prints, then run the tests again",
  },
  {
    when: ({ files }) => files.every(({ tests }) => tests.length === 0),
    says: "it holds no recorded test",
    fix: RUN_AGAIN,
  },
];

const refused = (says: string, fix: string): ReadResults => ({ kind: "refused", refusal: { says, fix } });

const isOurs = (value: unknown): value is Results =>
  typeof value === "object" && value !== null && "format" in value && value.format === FORMAT;

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const readResults = (text: string | undefined): ReadResults => {
  if (text === undefined) return refused("there are no recorded test results", RUN_AGAIN);

  const results = parsed(text);
  if (!isOurs(results)) return refused("it was not written by this version of the reporter", RUN_AGAIN);

  const reason = REFUSALS.find(({ when }) => when(results));
  return reason === undefined ? { kind: "usable", results } : refused(reason.says, reason.fix);
};
