import { RULEBOOK } from "../paths/rulebook.ts";
import type { Claim } from "./model.ts";

const NO_ZONE = `A file matches no zone, so no boundary or seam rule applies to it.

Do this:
- Move it under an existing zone.
- Or declare a zone that covers it.
- Or leave its folder out with \`ignoreDirectories\`, when the folder is not part of this project. The key replaces the default list, so name the default folders in it again. A trueup.config.ts can spread \`IGNORED_DIRECTORIES\` instead.
- Run \`{trueup} explain <file>\` to see what a location would allow.`;

const UNREAD_RULEBOOK = `The root rulebook does not read this one, so the rules in it hold nothing.

Do this:
- Name its folder under \`members\` in the root rulebook first. The package may get its rulebook after that.
- Or declare a zone that covers it, when it is not meant to rule this project.

Not the fix: writing the package without a rulebook. Its files match no zone either.`;

const remediesFor = (files: readonly string[]): string => {
  const unread = files.filter(RULEBOOK.isNamedBy).length;
  if (unread === 0) return NO_ZONE;
  return unread === files.length ? UNREAD_RULEBOOK : `${UNREAD_RULEBOOK}\n\n${NO_ZONE}`;
};

const everyFileBelongsToAZone: Claim = {
  name: "every-file-belongs-to-a-zone",
  check: ({ zones }) => ({
    findings: zones.unclassified.map((file) => ({
      severity: "error",
      message: RULEBOOK.isNamedBy(file) ? "is a rulebook that the root rulebook does not read" : "matches no zone",
      file,
      start: null,
    })),
    guidance: remediesFor(zones.unclassified),
  }),
};

const everyZoneHasAFile: Claim = {
  name: "every-zone-has-a-file",
  check: ({ zones }) => ({
    findings: zones.emptyZones.map((zone) => ({
      severity: "error",
      message: `zone ${zone} matches no file`,
      file: null,
      start: null,
    })),
    guidance: `A declared zone matches nothing, which silently disables every rule naming it.

Do this:
- Fix its patterns.
- Or remove the zone.
- When it was planned and its code is still to come, leave the finding for a person to accept into the baseline. Once its first file is there, the run asks to drop that entry.`,
  }),
};

const everyZonePatternMatchesAFile: Claim = {
  name: "every-zone-pattern-matches-a-file",
  check: ({ zones }) => ({
    findings: zones.deadPatterns.map(({ zone, pattern }) => ({
      severity: "error",
      message: `zone ${zone} pattern ${pattern} matches no file`,
      file: null,
      start: null,
    })),
    guidance: `A zone pattern matches nothing.

Do this:
- Check the zones above it first: a file belongs to the first zone that matches it.
- Fix the pattern, or delete it.
- When the files it was planned for are still to come, leave the finding for a person to accept into the baseline.`,
  }),
};

export const completenessClaims: readonly Claim[] = [
  everyFileBelongsToAZone,
  everyZoneHasAFile,
  everyZonePatternMatchesAFile,
];
