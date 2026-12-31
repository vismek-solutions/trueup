import { dirname } from "node:path";
import { baselinePathIn } from "../../adapters/baseline-file.ts";
import { modeOf, rebased, requestFrom } from "../../adapters/claude-code-hook.ts";
import { hookSettingsIn } from "../../adapters/commands/hook-settings.ts";
import { checkoutHolding, sitsAbove } from "../../adapters/git/worktrees.ts";
import { type Root, rootAt, rootsAbove } from "../../config/roots.ts";
import { protectionOf } from "../../guard/protected.ts";
import { RULEBOOK } from "../../paths/rulebook.ts";
import type { Decision, HookRequest } from "../../ports/proposal.ts";
import { withImports } from "./imported.ts";

export interface Start {
  readonly cwd: string;
  readonly project?: string | undefined;
  readonly config?: string | undefined;
}

export interface Asked {
  readonly request: HookRequest;
  readonly root: Root | null;
  readonly protection: Decision;
}

interface Home {
  readonly root: Root;
  readonly path: string;
}

const ALLOW: Decision = { verdict: "allow", reasons: [] };

export const targetOf = (request: HookRequest): string | null =>
  request.kind === "propose" ? request.proposal.path : request.path;

// an agent can change into any folder and write a rulebook there, so only the outermost one counts from cwd
export const rootsFrom = async ({ cwd, project, config }: Start): Promise<readonly Root[]> => {
  if (config !== undefined) return [await rootAt(config)];

  const here = await rootsAbove(cwd);
  return project === undefined ? here : [...(await rootsAbove(project)), ...here.slice(-1)];
};

const holderOf = (roots: readonly Root[], path: string) => {
  for (const root of roots) {
    const checkout = checkoutHolding(root.root, path);
    if (checkout !== null) return { root, checkout };
  }
  return null;
};

const homeOf = async (roots: readonly Root[], path: string, follows = true): Promise<Home | null> => {
  const holder = holderOf(roots, path);
  if (holder === null) return null;

  const { root, checkout } = holder;
  if (checkout.root === root.root) return { root, path: checkout.path };
  return follows ? homeOf(await rootsAbove(checkout.root), path, false) : null;
};

const governsFrom = ({ cwd, project = cwd }: Start, path: string): boolean =>
  RULEBOOK.isNamedBy(path) && [cwd, project].some((folder) => sitsAbove(path, folder));

export interface Touched {
  readonly start: Start;
  readonly paths: readonly string[];
  readonly mode: string | null;
  readonly written: boolean;
}

export const protectionUnder = ({ root, rules }: Root, { start, ...touched }: Touched): Decision => {
  if (rules === null) return ALLOW;

  const { paths } = touched;
  const folders = paths.map((path) => dirname(dirname(path))).filter((folder) => rules.holds(folder));
  return protectionOf({
    ...touched,
    root,
    always: [
      baselinePathIn(root),
      ...withImports(rules.ruleFiles()),
      ...paths.filter((path) => governsFrom(start, path) || rules.owns(path)),
      ...folders.flatMap(hookSettingsIn),
    ],
    protect: rules.protect,
  });
};

const protectionOutside = (path: string, { start, ...touched }: Touched): Decision =>
  governsFrom(start, path)
    ? protectionOf({ ...touched, root: dirname(path), always: [path], protect: undefined })
    : ALLOW;

export const baseOf = async (start: Start, roots: readonly Root[]): Promise<Root | null> =>
  (await homeOf(roots, start.cwd))?.root ?? roots[0] ?? null;

export const askedIn = async (start: Start, payload: unknown): Promise<Asked | null> => {
  const roots = await rootsFrom(start);
  const base = await baseOf(start, roots);

  const request = requestFrom(payload, base?.root ?? start.cwd);
  if (request === null) return null;

  const named = targetOf(request);
  if (named === null) return { request, root: base, protection: ALLOW };

  const home = await homeOf(roots, named);
  const root = home?.root ?? null;
  const path = home?.path ?? named;
  const touched = { start, paths: [path], mode: modeOf(payload), written: request.kind === "review" };
  return {
    request: rebased(request, path),
    root,
    protection: root === null ? protectionOutside(path, touched) : protectionUnder(root, touched),
  };
};
