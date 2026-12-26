const nameFrom = (folder: string, parts: number): string => folder.split("/").slice(-parts).join("-");

const setApart = (group: readonly string[], taken: ReadonlySet<string>, parts: number): boolean => {
  const names = new Set(group.map((folder) => nameFrom(folder, parts)));
  return names.size === group.length && ![...names].some((name) => taken.has(name));
};

const partsThatSetApart = (group: readonly string[], taken: ReadonlySet<string>): number => {
  const deepest = Math.max(...group.map((folder) => folder.split("/").length));
  let parts = 2;
  while (parts < deepest && !setApart(group, taken, parts)) parts += 1;
  return parts;
};

const unusedName = (name: string, taken: ReadonlySet<string>, count = 2): string => {
  if (!taken.has(name)) return name;
  const numbered = `${name}-${count}`;
  return taken.has(numbered) ? unusedName(name, taken, count + 1) : numbered;
};

export const memberNamer = (folders: readonly string[]): ((folder: string) => string) => {
  const groups = new Map<string, string[]>();
  for (const folder of folders) {
    const name = nameFrom(folder, 1);
    groups.set(name, [...(groups.get(name) ?? []), folder]);
  }

  const taken = new Set(groups.keys());
  const names = new Map<string, string>();
  for (const [shared, group] of groups) {
    if (group.length === 1) continue;
    taken.delete(shared);
    const parts = partsThatSetApart(group, taken);
    for (const folder of group) {
      const name = unusedName(nameFrom(folder, parts), taken);
      taken.add(name);
      names.set(folder, name);
    }
  }

  return (folder) => names.get(folder) ?? nameFrom(folder, 1);
};
