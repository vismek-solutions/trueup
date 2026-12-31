import { dirname } from "node:path";
import { RULEBOOK } from "../paths/rulebook.ts";
import type { Protection } from "../ports/protection.ts";
import { rootSettingsAt, rulebooksInCheckoutAbove } from "./load.ts";
import { configIn, memberDirectories, type Membership, membershipIn } from "./member-folders.ts";
import { isWritten, NewerFormat, writtenMemberAt, writtenRootAt } from "./written/read.ts";
import { ruleFilesNamedIn } from "./written/rules.ts";

export interface RootRules extends Membership {
  readonly protect: Protection | undefined;
  readonly members: readonly string[];
  /** The files of this repository that a `trueup.yaml` names as rules, and each configuration that is code itself. */
  readonly ruleFiles: () => readonly string[];
}

export interface Root {
  readonly path: string;
  readonly root: string;
  readonly rules: RootRules | null;
}

const ruleFilesOf = (rulebook: string, read: typeof writtenRootAt | typeof writtenMemberAt): readonly string[] =>
  isWritten(rulebook) ? ruleFilesNamedIn(rulebook, read) : [rulebook];

const ruleFilesUnder = (path: string, members: readonly string[]): readonly string[] => [
  ...ruleFilesOf(path, writtenRootAt),
  ...memberDirectories(dirname(path), members).flatMap((directory) => {
    const rulebook = configIn(directory);
    return rulebook === null ? [] : ruleFilesOf(rulebook, writtenMemberAt);
  }),
];

// a rulebook this version is too old for still says that its project wants to be protected
const HELD_WHOLE: RootRules = {
  protect: undefined,
  members: [],
  holds: () => true,
  owns: RULEBOOK.isNamedBy,
  ruleFiles: () => [],
};

const rulesAt = async (path: string): Promise<RootRules | null> => {
  try {
    const { protect, members = [] } = await rootSettingsAt(path);
    return {
      protect,
      members,
      ...membershipIn(dirname(path), members),
      ruleFiles: () => ruleFilesUnder(path, members),
    };
  } catch (failure) {
    return failure instanceof NewerFormat ? HELD_WHOLE : null;
  }
};

export const rootAt = async (path: string): Promise<Root> => ({
  path,
  root: dirname(path),
  rules: await rulesAt(path),
});

// a root that cannot be read may still claim anything below it as a package
const claims = ({ rules }: Root, rulebook: string): boolean => rules === null || rules.owns(rulebook);

export const rootsAbove = async (from: string): Promise<readonly Root[]> => {
  const outermostFirst = await Promise.all(rulebooksInCheckoutAbove(from).toReversed().map(rootAt));

  const roots: Root[] = [];
  for (const found of outermostFirst) {
    if (!roots.some((outer) => claims(outer, found.path))) roots.push(found);
  }
  return roots.toReversed();
};
