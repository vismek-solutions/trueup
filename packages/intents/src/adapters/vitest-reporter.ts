import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import type { Reporter, TestCase, TestModule, TestRunEndReason, TestSuite, Vitest } from "vitest/node";
import { FORMAT, type RecordedFile, type RecordedTest, type Results, type Sources } from "../evidence/results.ts";
import { GitFailed, repositoryRoot, sourcesIn } from "./repository.ts";

export interface IntentsReporterOptions {
  readonly outputFile: string;
}

const hookErrorsAround = (group: TestSuite | TestModule): number =>
  group.errors().length + (group.type === "suite" ? hookErrorsAround(group.parent) : 0);

const recordedTest = (test: TestCase): RecordedTest => ({
  title: test.fullName,
  state: test.result().state,
  expectedFailure: test.options.fails === true,
  retries: test.diagnostic()?.retryCount ?? 0,
  hookErrors: hookErrorsAround(test.parent),
});

// a type test never runs its body, so it cannot call expect whatever the setting says
const requiresAssertions = (module: TestModule): boolean =>
  module.project.config.expect?.requireAssertions === true && module.meta().typecheck !== true;

const recordedFile = (root: string, module: TestModule): RecordedFile => ({
  file: relative(root, module.moduleId).split(sep).join("/"),
  loaded: module.errors().length === 0,
  requiresAssertions: requiresAssertions(module),
  tests: Array.from(module.children.allTests(), recordedTest),
});

interface Start {
  readonly root: string;
  readonly sources: Sources;
}

const startIn = (directory: string): Start | GitFailed => {
  try {
    const root = repositoryRoot(directory);
    return { root, sources: sourcesIn(root) };
  } catch (error) {
    if (error instanceof GitFailed) return error;
    throw error;
  }
};

const notRecorded = ({ message, fix }: GitFailed): string =>
  ["The trueup-intents reporter did not record this test run.", `  ${message}`, `  To record it, ${fix}.`].join("\n");

export class IntentsReporter implements Reporter {
  readonly #options: IntentsReporterOptions;
  #directory = "";
  #outputFile = "";
  #warn: (text: string) => void = () => {};
  #start: Start | GitFailed = { root: "", sources: {} };

  constructor(options: IntentsReporterOptions) {
    if (typeof options?.outputFile !== "string") {
      throw new Error("the trueup-intents reporter needs an outputFile, the path to write its results to");
    }
    this.#options = options;
  }

  onInit({ config, logger }: Vitest): void {
    this.#directory = config.root;
    this.#outputFile = resolve(config.root, this.#options.outputFile);
    this.#warn = (text) => logger.warn(text);
  }

  onTestRunStart(): void {
    rmSync(this.#outputFile, { force: true });
    this.#start = startIn(this.#directory);
  }

  onTestRunEnd(
    modules: readonly TestModule[],
    unhandledErrors: readonly unknown[],
    reason: TestRunEndReason,
  ): void {
    const start = this.#start;
    if (start instanceof GitFailed) {
      this.#warn(notRecorded(start));
      return;
    }

    const results: Results = {
      format: FORMAT,
      interrupted: reason === "interrupted",
      unhandledErrors: unhandledErrors.length,
      sources: start.sources,
      files: modules.map((module) => recordedFile(start.root, module)),
    };
    mkdirSync(dirname(this.#outputFile), { recursive: true });
    writeFileSync(this.#outputFile, JSON.stringify(results, null, 1));
  }
}
