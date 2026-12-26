import { run } from "../client/run.ts";

const rows = (user: string) => run(`totals ${user}`);

export const totalOf = (user: string) => rows(user).length;

export const euro = (amount: number) => `${amount} EUR`;

export const percent = (part: number) => `${part} %`;
