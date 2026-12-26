import { run } from "../client/run.ts";

export default function usersOf(team: string) {
  return run(`users ${team}`);
}
