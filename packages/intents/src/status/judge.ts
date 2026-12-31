import type { CheckKind, Intent } from "@vismek-solutions/trueup-schema";
import type { RecordedFile, RecordedTest, Results, Sources } from "../evidence/results.ts";
import { covering, firstChange, type InScope } from "./changes.ts";
import { type Finding, type JudgedIntent, worstOf } from "./model.ts";
import { tagOf } from "./tags.ts";
import { technicalTestsOf } from "./tests.ts";

export interface Evidence {
  readonly results: Results | undefined;
  readonly sources: Sources;
  readonly filesNaming: (tag: string) => readonly string[];
}

interface Asked {
  readonly tag: string;
  readonly inScope: InScope;
  readonly evidence: Evidence;
}

interface Ran {
  readonly file: RecordedFile;
  readonly test: RecordedTest;
  readonly changed: string | undefined;
}

type Verdict = Pick<Finding, "status" | "says" | "fix">;

const RUN_AGAIN = "run the tests again";
const OR_TAKE_IT_OUT = "or take the name out if no Vitest test in this file proves the claim";

const WEAKNESSES: readonly { readonly when: (ran: Ran) => boolean; readonly verdict: (ran: Ran) => Verdict }[] = [
  {
    when: ({ changed }) => changed !== undefined,
    verdict: ({ changed }) => ({
      status: "not run",
      says: `${changed} is not the same as when this test ran`,
      fix: RUN_AGAIN,
    }),
  },
  {
    when: ({ test }) => test.expectedFailure,
    verdict: () => ({
      status: "fails",
      says: "this test is marked to fail, so it passes while the claim is false",
      fix: "make the claim true, then remove the mark from the test",
    }),
  },
  {
    when: ({ test }) => test.state === "failed",
    verdict: () => ({
      status: "fails",
      says: "this test failed",
      fix: "correct the error Vitest prints for the test, and do not make the test check less",
    }),
  },
  {
    when: ({ test }) => test.hookErrors > 0,
    verdict: () => ({
      status: "fails",
      says: "a hook around this test failed, or its file did",
      fix: "correct the error Vitest prints for the hook or the file",
    }),
  },
  {
    when: ({ test }) => test.state !== "passed",
    verdict: () => ({
      status: "not run",
      says: "this test was skipped",
      fix: "remove the skip, the only or the filter that left it out, then run the tests again",
    }),
  },
  {
    when: ({ test }) => test.requiresAssertions === false,
    verdict: () => ({
      status: "not run",
      says: "this test ran without requireAssertions, so a pass may hide a test that checks nothing",
      fix: "set test.expect.requireAssertions to true in the Vitest config of its package, remove any vi.setConfig that turns it off, then run the tests again",
    }),
  },
  {
    when: ({ test }) => test.requiresAssertions === undefined,
    verdict: () => ({
      status: "not run",
      says: "this is a type test, or a result from a run without the trueup-intents reporter, so a pass may hide a test that checks nothing",
      fix: "name the claim in a test that runs, with the reporter in every run you merge",
    }),
  },
  {
    when: ({ test }) => test.retries > 0,
    verdict: () => ({
      status: "unstable",
      says: "this test failed first and passed when it was tried again",
      fix: "find out why the first try failed, since the claim did not hold then",
    }),
  },
];

const CLEAN: Verdict = { status: "passes", says: "this test passed" };

const NO_TEST = (tag: string): Finding => ({
  status: "no test",
  says: "no test names this claim",
  fix: `write a test with ${tag} in its title`,
});

const NOT_SIGNED: Finding = {
  status: "not signed",
  says: "a person has to judge this claim, and signing is not supported yet",
};

const judgedTest = (ran: Ran): Finding => {
  const weakness = WEAKNESSES.find(({ when }) => when(ran));
  return { file: ran.file.file, title: ran.test.title, ...(weakness?.verdict(ran) ?? CLEAN) };
};

const missing = (file: string, says: string, fix: string): Finding => ({ status: "not run", file, says, fix });

const missedIn = (file: string, { tag, evidence }: Asked): readonly Finding[] => {
  if (evidence.results === undefined) return [missing(file, "there are no results to read for this file", RUN_AGAIN)];

  const runs = evidence.results.files.filter((run) => run.file === file);
  if (runs.length === 0) {
    const fix = `run the tests with this file included, ${OR_TAKE_IT_OUT}`;
    return [missing(file, "this file names the claim and is not in the results", fix)];
  }

  return runs
    .filter(({ tests }) => !tests.some(({ title }) => title.includes(tag)))
    .map(({ loaded }) =>
      loaded
        ? missing(
            file,
            "this file names the claim, and no test with that title ran",
            `put the claim in the title of a test here, ${OR_TAKE_IT_OUT}`,
          )
        : missing(file, "this file did not load, so its tests never ran", "correct the error Vitest prints for the file"),
    );
};

const testFindings = (asked: Asked): readonly Finding[] => {
  const { tag, inScope, evidence } = asked;
  const { results, sources, filesNaming } = evidence;

  const judged = (results?.files ?? []).flatMap((file) => {
    const named = file.tests.filter(({ title }) => title.includes(tag));
    if (results === undefined || named.length === 0) return [];
    const changed = firstChange(results.sources, sources, (path) => path === file.file || inScope(path));
    return named.map((test) => judgedTest({ file, test, changed }));
  });

  const findings = [...judged, ...filesNaming(tag).flatMap((file) => missedIn(file, asked))];
  return findings.length === 0 ? [NO_TEST(tag)] : findings;
};

const FINDINGS: Readonly<Record<CheckKind, (asked: Asked) => readonly Finding[]>> = {
  test: testFindings,
  person: () => [NOT_SIGNED],
};

export const judgeIntent = (intent: Intent, evidence: Evidence): JudgedIntent => {
  const inScope = covering(intent.covers);
  const { file, id, goal, about } = intent;
  const claims = intent.claims.map(({ says, check, ...claim }) => {
    const findings = FINDINGS[check]({ tag: tagOf(id, claim.id), inScope, evidence });
    return { id: claim.id, says, status: worstOf(findings), findings };
  });
  const technical = evidence.results === undefined ? undefined : technicalTestsOf(id, evidence.results);
  return { file, id, goal, about, claims, technical };
};
