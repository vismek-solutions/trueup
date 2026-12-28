import type { Project } from "../../project/model.ts";

export interface MemberFolder {
  readonly name: string;
  readonly directory: string;
}

const CODE = /\.[cm]?[jt]sx?$/;
const INSTALLED = "/node_modules/";

const holderAmong = (members: readonly MemberFolder[]): ((place: string) => MemberFolder | undefined) => {
  const innermostFirst = [...members].sort((left, right) => right.directory.length - left.directory.length);
  return (place) => innermostFirst.find(({ directory }) => place.startsWith(`${directory}/`));
};

const unreadFileByMember = (project: Project, members: readonly MemberFolder[]): Map<string, string> => {
  const holderOf = holderAmong(members);
  const unread = new Map<string, string>();

  for (const { from, target } of project.reaches()) {
    if (target.kind !== "external" || target.path === null) continue;

    const place = project.relative(target.path);
    if (!CODE.test(place) || place.includes(INSTALLED)) continue;

    const holder = holderOf(place);
    if (holder === undefined || holder === holderOf(project.relative(from))) continue;

    unread.set(holder.name, unread.get(holder.name) ?? place);
  }

  return unread;
};

export const unreadMemberNotices = (project: Project, members: readonly MemberFolder[]): string[] => {
  const unread = unreadFileByMember(project, members);
  const names = [...unread.keys()].sort();
  const [first] = names;
  if (first === undefined) return [];

  const named = new Intl.ListFormat("en", { type: "disjunction" }).format(names);
  return [
    `imports of ${named} lead to files this run does not read, such as ${unread.get(first)}, so no rule judges them.` +
      " Map each package name to its source under paths in tsconfig.json.",
  ];
};
