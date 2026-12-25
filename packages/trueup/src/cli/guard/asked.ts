import { dirname } from "node:path";
import { baselinePathIn } from "../../adapters/baseline-file.ts";
import { modeOf, rebased, requestFrom } from "../../adapters/claude-code-hook.ts";
import { hookSettingsIn } from "../../adapters/commands/hook-settings.ts";
import { checkoutHolding, sitsAbove } from "../../adapters/git/worktrees.ts";
import { namesRulebook } from "../../config/member-folders.ts";
import { type Root, rootAt, rootsAbove } from "../../config/roots.ts";
import { protectionOf } from "../../guard/protected.ts";
import type { Decision, HookRequest } from "../../ports/proposal.ts";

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
  namesRulebook(path) && [cwd, project].some((folder) => sitsAbove(path, folder));

interface Touched {
  readonly root: Root | null;
  readonly path: string;
  readonly mode: string | null;
  readonly written: boolean;
}

const protectionIn = (start: Start, { root, path, mode, written }: Touched): Decision => {
  const governs = governsFrom(start, path);
  if (root === null) {
    return governs
      ? protectionOf({ root: dirname(path), path, always: [path], protect: undefined, mode, written })
      : ALLOW;
  }
  if (root.rules === null) return ALLOW;

  const folder = dirname(dirname(path));
  return protectionOf({
    root: root.root,
    path,
    always: [
      baselinePathIn(root.root),
      ...(governs || root.rules.owns(path) ? [path] : []),
      ...(root.rules.holds(folder) ? hookSettingsIn(folder) : []),
    ],
    protect: root.rules.protect,
    mode,
    written,
  });
};

export const askedIn = async (start: Start, payload: unknown): Promise<Asked | null> => {
  const roots = await rootsFrom(start);
  const base = (await homeOf(roots, start.cwd))?.root ?? roots[0] ?? null;

  const request = requestFrom(payload, base?.root ?? start.cwd);
  if (request === null) return null;

  const named = targetOf(request);
  if (named === null) return { request, root: base, protection: ALLOW };

  const home = await homeOf(roots, named);
  const root = home?.root ?? null;
  const path = home?.path ?? named;
  return {
    request: rebased(request, path),
    root,
    protection: protectionIn(start, {
      root,
      path,
      mode: modeOf(payload),
      written: request.kind === "review",
    }),
  };
};
