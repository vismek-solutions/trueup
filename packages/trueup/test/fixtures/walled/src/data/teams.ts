import { run } from "../client/run.ts";

export default (name: string) => run(`teams ${name}`);
