const nameFrom = (folder: string, parts: number): string => folder.split("/").slice(-parts).join("-");

const partsThatSetApart = (group: readonly string[], taken: ReadonlySet<string>, parts = 2): number => {
  const names = new Set(group.map((folder) => nameFrom(folder, parts)));
  const apart = names.size === group.length && ![...names].some((name) => taken.has(name));
  const usedUp = group.every((folder) => folder.split("/").length <= parts);

  return apart || usedUp ? parts : partsThatSetApart(group, taken, parts + 1);
};

export const memberNamer = (folders: readonly string[]): ((folder: string) => string) => {
  const groups = new Map<string, string[]>();
  for (const folder of folders) {
    const name = nameFrom(folder, 1);
    groups.set(name, [...(groups.get(name) ?? []), folder]);
  }

  const taken = new Set(groups.keys());
  const partsOf = new Map<string, number>();
  for (const [shared, group] of groups) {
    if (group.length === 1) continue;
    const parts = partsThatSetApart(group, new Set([...taken].filter((name) => name !== shared)));
    partsOf.set(shared, parts);
    for (const folder of group) taken.add(nameFrom(folder, parts));
  }

  return (folder) => nameFrom(folder, partsOf.get(nameFrom(folder, 1)) ?? 1);
};
