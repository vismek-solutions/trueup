import { dirname } from "node:path";
import type { Protection } from "../ports/protection.ts";
import { rootConfigAt, rulebooksInCheckoutAbove } from "./load.ts";
import { memberMatcher, namesRulebook } from "./member-folders.ts";

export interface RootRules {
  readonly protect: Protection | undefined;
  readonly members: readonly string[];
  /** Whether a directory is the root or a package of it. */
  readonly holds: (directory: string) => boolean;
  readonly owns: (path: string) => boolean;
}

export interface Root {
  readonly path: string;
  readonly root: string;
  readonly rules: RootRules | null;
}

const rulesAt = async (path: string): Promise<RootRules | null> => {
  try {
    const { protect, members = [] } = await rootConfigAt(path);
    const root = dirname(path);
    const isMember = memberMatcher(root, members);

    const holds = (directory: string): boolean => directory === root || isMember(directory);

    return {
      protect,
      members,
      holds,
      owns: (candidate) => namesRulebook(candidate) && holds(dirname(candidate)),
    };
  } catch {
    return null;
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
