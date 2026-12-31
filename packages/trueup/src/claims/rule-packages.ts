import { satisfies, validRange } from "semver";
import type { Claim } from "./model.ts";

export interface RulePackage {
  readonly name: string;
  readonly wanted: string;
  readonly installed: readonly string[];
}

export interface AgreedPackages {
  readonly configPath: string;
  readonly packages: readonly RulePackage[];
}

const GUIDANCE = `The rules that run are not the ones this project agreed on. \`rulePackages\` names one version for each package of rules, and another one is installed.

Do this:
- Install the version that \`rulePackages\` names.
- Or raise the version there, when the project moves to the new rules. Read first what they changed.

Not the fix: removing the line. The rules of the package can then change with every install, and no run says so.`;

const differenceIn = ({ name, wanted, installed }: RulePackage): string | null => {
  if (validRange(wanted) === null) return `asks for ${name} ${wanted}, which is not a version or a range of versions`;
  if (installed.length === 0) return `asks for ${name} ${wanted}, but the package is not installed`;

  const others = installed.filter((version) => !satisfies(version, wanted));
  return others.length === 0 ? null : `asks for ${name} ${wanted}, but ${others.join(" and ")} is installed`;
};

export const rulePackageClaim = ({ configPath, packages }: AgreedPackages): Claim => ({
  name: "every-rule-package-has-the-agreed-version",
  check: () => ({
    guidance: GUIDANCE,
    findings: packages.flatMap((agreed) => {
      const message = differenceIn(agreed);
      return message === null ? [] : [{ severity: "error" as const, message, file: configPath, start: null }];
    }),
  }),
});
