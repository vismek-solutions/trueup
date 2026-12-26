import { run } from "../client/run.ts";

export const ordersOf = (user: string) => run(`orders ${user}`);
