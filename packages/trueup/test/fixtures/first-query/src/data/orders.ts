import { run } from "../client/run.ts";

export const ordersOf = (user: string): string[] => run(`orders ${user}`);
