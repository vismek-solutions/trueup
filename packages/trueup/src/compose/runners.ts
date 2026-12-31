import { biomeRunner } from "../adapters/biome-runner.ts";
import { eslintRunner } from "../adapters/eslint-runner.ts";
import { fallowRunner } from "../adapters/fallow-runner.ts";
import { oxlintRunner } from "../adapters/oxlint-runner.ts";
import type { Runner, WrittenRunner } from "../ports/runner.ts";

type Use = WrittenRunner["use"];
type Named<Name extends Use> = Extract<WrittenRunner, { readonly use: Name }>;
type Builders = { readonly [Name in Use]: (written: Named<Name>) => Runner };

const repairs = (write: boolean | undefined): boolean => write === true && process.env.CI === undefined;

const BUILDERS: Builders = {
  biome: (written) => biomeRunner({ ...written, write: repairs(written.write) }),
  oxlint: (written) => oxlintRunner({ ...written, write: repairs(written.write) }),
  eslint: (written) => eslintRunner({ ...written, write: repairs(written.write) }),
  fallow: fallowRunner,
};

const builtFrom = <Name extends Use>(written: Named<Name> & { readonly use: Name }): Runner =>
  BUILDERS[written.use](written);

/** The linter itself, for one that a rulebook only names. */
export const runnerOf = (runner: Runner | WrittenRunner): Runner => ("use" in runner ? builtFrom(runner) : runner);
