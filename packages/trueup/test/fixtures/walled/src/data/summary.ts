import { run } from "../client/run.ts";

export const summariesOf = (user: string) => run(`summaries ${user}`);

export const firstSummaryOf = (user: string) => summariesOf(user)[0];
