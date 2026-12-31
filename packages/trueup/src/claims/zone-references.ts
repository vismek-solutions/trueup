import type { Claim } from "./model.ts";

export interface ZoneReference {
  readonly rule: string;
  readonly zone: string;
}

const OPENS_ANOTHER_PACKAGE = `
- Or, to open another package, list it under \`allow\` at the top of the package's config.
  The boundaries in that file can name only its own zones.`;

const namesAnotherPackage = (missing: string, declared: readonly string[]): boolean => {
  const written = missing.slice(missing.indexOf("/") + 1);
  if (written === missing) return false;
  return declared.some((name) => name.startsWith(`${written}/`) || (name === written && name.includes("/")));
};

export function zoneReferencesExistClaim(references: readonly ZoneReference[]): Claim {
  return {
    name: "every-rule-names-a-declared-zone",
    check: ({ zones }) => {
      const declared = new Set(zones.declaredNames);
      const missing = references.filter((reference) => !declared.has(reference.zone));
      const crossing = missing.some(({ zone }) => namesAnotherPackage(zone, zones.declaredNames));

      return {
        findings: missing.map((reference) => ({
          severity: "error" as const,
          message: `${reference.rule} names zone ${reference.zone}, which is not declared`,
          file: null,
          start: null,
        })),
        guidance: `A rule names a zone that is not declared, so it does not enforce what it says.

Do this:
- Correct the name in the rule.
- Or declare the zone it names.${crossing ? OPENS_ANOTHER_PACKAGE : ""}`,
      };
    },
  };
}
