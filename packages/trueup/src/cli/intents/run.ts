import { fileURLToPath, pathToFileURL } from "node:url";
import { type CommandInput, EXIT_ERRORS } from "../command.ts";
import { INTENTS_PACKAGE, intentsModule } from "./location.ts";

interface IntentsPackage {
  readonly runIntents: (input: CommandInput) => number;
}

export async function runIntentsCommand(input: CommandInput): Promise<number> {
  const found = intentsModule(fileURLToPath(import.meta.url), input.cwd);
  if (found === undefined) {
    input.write("trueup intents is a package of its own, and this project does not have it. Install it with:");
    input.write("");
    input.write(`  npm install --save-dev ${INTENTS_PACKAGE}`);
    return EXIT_ERRORS;
  }

  const { runIntents }: IntentsPackage = await import(pathToFileURL(found).href);
  return runIntents(input);
}
