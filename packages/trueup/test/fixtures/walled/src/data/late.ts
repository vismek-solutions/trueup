export const lateOf = async (user: string) => (await import("../client/run.ts")).run(`late ${user}`);

export const lateLabel = (id: string) => `late ${id}`;
