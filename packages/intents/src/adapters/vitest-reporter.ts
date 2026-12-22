import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import type { Reporter, TestCase, TestModule, TestRunEndReason, TestSuite, Vitest } from "vitest/node";
import { FORMAT, type RecordedFile, type RecordedTest, type Results, type Sources } from "../evidence/results.ts";
import { repositoryRoot, sourcesIn } from "./repository.ts";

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

export class IntentsReporter implements Reporter {
  readonly #options: IntentsReporterOptions;
  #outputFile = "";
  #root = "";
  #sources: Sources = {};

  constructor(options: IntentsReporterOptions) {
    if (typeof options?.outputFile !== "string") {
      throw new Error("the trueup-intents reporter needs an outputFile, the path to write its results to");
    }
    this.#options = options;
  }

  onInit(vitest: Vitest): void {
    this.#outputFile = resolve(vitest.config.root, this.#options.outputFile);
    this.#root = repositoryRoot(vitest.config.root);
  }

  onTestRunStart(): void {
    rmSync(this.#outputFile, { force: true });
    this.#sources = sourcesIn(this.#root);
  }

  onTestRunEnd(
    modules: readonly TestModule[],
    unhandledErrors: readonly unknown[],
    reason: TestRunEndReason,
  ): void {
    const results: Results = {
      format: FORMAT,
      interrupted: reason === "interrupted",
      unhandledErrors: unhandledErrors.length,
      sources: this.#sources,
      files: modules.map((module) => recordedFile(this.#root, module)),
    };
    mkdirSync(dirname(this.#outputFile), { recursive: true });
    writeFileSync(this.#outputFile, JSON.stringify(results, null, 1));
  }
}
