import type { RunnerTestCase, TestRunner as Runner } from "vitest";

declare module "vitest" {
  interface TaskMeta {
    trueupRequiresAssertions?: boolean;
  }
}

declare global {
  var __vitest_index__: typeof import("vitest") | undefined;
}

// a plain import can load a second installed copy of Vitest, which breaks expect in the running one
const { TestRunner } = globalThis.__vitest_index__ ?? (await import("vitest"));

const vitestCheck = TestRunner.prototype.onAfterTryTask;

function noteThenCheck(this: Runner, test: RunnerTestCase): void {
  test.meta.trueupRequiresAssertions = this.config.expect.requireAssertions === true;
  vitestCheck.call(this, test);
}

// one worker can load this file again for every test file
if (vitestCheck.name !== noteThenCheck.name) TestRunner.prototype.onAfterTryTask = noteThenCheck;
