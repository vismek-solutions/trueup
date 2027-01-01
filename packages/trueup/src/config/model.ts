import type { BoundaryRule, RefusalNotes } from "../claims/boundary.ts";
import type { Rule } from "../claims/custom.ts";
import type { IsolationRule } from "../claims/isolation/siblings.ts";
import type { ApiSurface } from "../claims/members/api-surface.ts";
import type { MemberGrants } from "../claims/members/grants.ts";
import type { MemberFolder } from "../claims/members/unread.ts";
import type { DirectoryLimit } from "../claims/placement/directories.ts";
import type { ReviewBudget } from "../claims/review/budget.ts";
import type { AgreedPackages } from "../claims/rule-packages.ts";
import type { SeamRule } from "../claims/seam.ts";
import type { TextSettings } from "../text/claims.ts";
import type { Changes } from "../ports/changes.ts";
import type { Protection } from "../ports/protection.ts";
import type { Runner, WrittenRunner } from "../ports/runner.ts";
import type { ZoneDefinition } from "../zones/model.ts";
import type { WrittenRule } from "./written/read.ts";

export interface ZoneGrant {
  readonly package: string;
  readonly for: readonly string[];
}

export interface MemberConfig {
  readonly zones: readonly ZoneDefinition[];
  readonly allow?: readonly (string | ZoneGrant)[] | undefined;
  readonly boundaries?: readonly BoundaryRule[] | undefined;
  readonly seams?: readonly SeamRule[] | undefined;
  readonly isolate?: readonly IsolationRule[] | undefined;
  readonly rules?: readonly Rule[] | undefined;
  readonly maxFilesPerDirectory?: number | undefined;
  readonly doorsFromExports?: boolean | undefined;
}

export interface Settings {
  readonly zones?: readonly ZoneDefinition[] | undefined;
  readonly boundaries?: readonly BoundaryRule[] | undefined;
  readonly seams?: readonly SeamRule[] | undefined;
  readonly isolate?: readonly IsolationRule[] | undefined;
  readonly maxFilesPerDirectory?: number | undefined;
  readonly duplication?: number | undefined;
  readonly reviewable?: ReviewBudget | undefined;
  readonly colocation?: boolean | undefined;
  readonly readerships?: boolean | undefined;
  readonly testInternals?: boolean | undefined;
  readonly text?: TextSettings | undefined;
  readonly rules?: readonly Rule[] | undefined;
  readonly runners?: readonly Runner[] | undefined;
  readonly changes?: Changes | undefined;
  readonly extensions?: readonly string[] | undefined;
  readonly externals?: readonly string[] | undefined;
  readonly ignoreDirectories?: readonly string[] | undefined;
  readonly assets?: readonly string[] | undefined;
}

export interface ArchitectureConfig extends Settings {
  readonly command?: string | undefined;
  readonly deferAtWrite?: readonly string[] | undefined;
  readonly include?: readonly string[] | undefined;
  readonly members?: readonly string[] | undefined;
  readonly memberNames?: Readonly<Record<string, string>> | undefined;
  readonly protect?: Protection | undefined;
}

export type ScopedRule = Rule & {
  readonly covers: (path: string) => boolean;
};

/** What a configuration file says, before a rule or a linter named by it is found. */
export type ReadConfig = Omit<ArchitectureConfig, "rules" | "runners"> & {
  readonly rules?: readonly (Rule | WrittenRule)[] | undefined;
  readonly runners?: readonly (Runner | WrittenRunner)[] | undefined;
};

export type ResolvedConfig = Omit<ReadConfig, "rules"> & {
  readonly rulePackages?: AgreedPackages | undefined;
  readonly zones: readonly ZoneDefinition[];
  readonly assets: readonly string[];
  readonly boundaries: readonly BoundaryRule[];
  readonly seams: readonly SeamRule[];
  readonly isolate: readonly IsolationRule[];
  readonly rules: readonly ScopedRule[];
  readonly directoryLimits: readonly DirectoryLimit[];
  readonly apiSurfaces: readonly ApiSurface[];
  readonly grants: readonly MemberGrants[];
  readonly doorNotes: RefusalNotes;
  readonly memberFolders: readonly MemberFolder[];
};

export const defineConfig = (config: ArchitectureConfig): ArchitectureConfig => config;

export const defineMember = (config: MemberConfig): MemberConfig => config;
