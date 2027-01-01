import { DEFAULT_COMMAND } from "../report/invocation.ts";
import { type RulebookRequest, rulebookIn } from "./preamble.ts";

export const adviceLines = (command: string): readonly string[] => [
  `- \`${command} explain <file> <file>\` — run this **before** creating or moving files, naming them all in`,
  "  one call. It reports the zone each path falls into, which zones it may reach, and the",
  "  vocabulary it may not name.",
  `- \`${command} explain --needs=<file>,<file>\` — where a new file may live, given what it must import.`,
  "  Add `--read-by=<file>,<file>` with every file that will import it, since the colocation check",
  "  counts the readers. When no zone can hold it, the answer says what to do instead. With a path",
  "  in mind, name it before the flags, and the answer says what stands against that place.",
  `- \`${command} --dots\` — check the whole project. Run it before calling a change done. It prints`,
  "  one character per claim and explains only what failed.",
  `- \`${command} --next\` — the first problem to fix, with its remedy. \`--next=<claim>\` picks the claim.`,
  `- \`${command} --prune-baseline\` — drop the baseline entries the check calls stale. It accepts nothing`,
  "  new, so it is safe to run whenever the check asks for it.",
  `- \`${command} docs <topic>\` — the guide behind a claim, when its printed remedy is not enough.`,
  "  Name every topic in one call; a claim name works as a topic. With no topic it lists the pages.",
  `- \`${command} intents show\` — what each feature promises, when the project has a \`.intents\` directory.`,
  "  Read it before changing a feature, and name the promise in the title of the test that proves it.",
  "  A test of a technical detail names `[<feature>/technical]` instead.",
  "",
  "Every finding is printed with an explanation of what it means and how to resolve it. Read that",
  "explanation before changing anything.",
  "",
  "Fix the code, not the rule. Widening a boundary, adding a word to an allow list, or recording a",
  "violation in the baseline to make a check pass defeats the check. If a rule looks wrong, say so",
  "and leave it failing rather than editing it to be quiet.",
  "",
  "A correct fix often makes the count go up, because removing one violation exposes the ones",
  "standing behind it. Those problems were already there. Read the new findings and work through",
  "them rather than reverting a change that was right.",
];

export async function runAgentInstructions(asked: RulebookRequest): Promise<number> {
  const { write } = asked;
  const loaded = await rulebookIn(asked);
  if (typeof loaded === "number") return loaded;

  const { config } = loaded;
  const command = config.command ?? DEFAULT_COMMAND;
  const zones = config.zones.map((zone) => zone.name).join(", ");

  for (const line of [
    "## Architecture",
    "",
    `This project's structure is enforced. Zones: ${zones}.`,
    "",
    ...adviceLines(command),
  ]) {
    write(line);
  }

  return 0;
}
