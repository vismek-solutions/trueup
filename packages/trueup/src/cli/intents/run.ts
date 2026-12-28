import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type CommandInput, EXIT_ERRORS } from "../command.ts";
import { INTENTS_PACKAGE, intentsModule } from "./location.ts";

interface IntentsPackage {
  readonly runIntents: (input: CommandInput) => number;
}

const versionIn = (file: string, manifest: string): string =>
  (createRequire(file)(manifest) as { version: string }).version;

const versionNotice = (own: string, theirs: string): string =>
  `notice    trueup ${own} runs trueup-intents ${theirs} here, so this answer may not fit the guides and the changelog.` +
  " Install the same version of both packages.\n";

export async function runIntentsCommand(input: CommandInput): Promise<number> {
  const file = fileURLToPath(import.meta.url);
  const found = intentsModule(file, input.cwd);
  if (found === undefined) {
    input.write("trueup intents is a package of its own, and this project does not have it. Install it with:");
    input.write("");
    input.write(`  npm install --save-dev ${INTENTS_PACKAGE}`);
    return EXIT_ERRORS;
  }

  const own = versionIn(file, "../../../package.json");
  const theirs = versionIn(found, "../package.json");
  // the answer on stdout can be JSON
  if (own !== theirs) process.stderr.write(versionNotice(own, theirs));

  const { runIntents }: IntentsPackage = await import(pathToFileURL(found).href);
  return runIntents(input);
}
