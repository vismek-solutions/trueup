export const sharedDirectory = (files: readonly string[]): string => {
  const segments = files.map((file) => file.split("/").slice(0, -1));
  const common: string[] = [];

  for (const [index, name] of (segments[0] ?? []).entries()) {
    if (!segments.every((parts) => parts[index] === name)) break;
    common.push(name);
  }

  return common.join("/");
};
