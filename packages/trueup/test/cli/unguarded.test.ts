import { describe, expect, it } from "vitest";
import { runActivate } from "../../src/cli/activate/run.ts";
import { runCli } from "../../src/cli/main.ts";
import { fixtureAt, nowhere } from "../support/fixtures.ts";
import { wrote } from "../support/repository.ts";

const UNGUARDED = fixtureAt("unguarded");
const GUARDED = fixtureAt("explained");

const reportOf = async (cwd: string, argv: readonly string[] = []): Promise<string> => {
  let output = "";
  await runCli({ cwd, argv: [...argv], write: (line) => (output += `${line}\n`) });
  return output;
};

describe("a project that lets an agent edit its rulebook", () => {
  it("says so in the report, so an unguarded run cannot look like a guarded one", async () => {
    expect(await reportOf(UNGUARDED)).toContain("the rulebook is unguarded");
  });

  it("says so in the dots report too, which is the one an agent reads", async () => {
    expect(await reportOf(UNGUARDED, ["--dots"])).toContain("the rulebook is unguarded");
  });

  it("stays quiet when the rulebook is guarded", async () => {
    expect(await reportOf(GUARDED)).not.toMatch(/unguarded|^notice/m);
  });
});

describe("a project that makes an exception for a protected file", () => {
  const openingTo = (except: readonly string[], look: (cwd: string) => Promise<string>): Promise<string> =>
    nowhere((cwd) => {
      const zones = [{ name: "all", patterns: ["src/**"] }];
      const rules = { zones, members: ["packages/*"], protect: { except } };
      wrote(cwd, "trueup.config.ts", `export default ${JSON.stringify(rules)};\n`);
      wrote(cwd, "packages/app/trueup.config.ts", `export default ${JSON.stringify({ zones })};\n`);
      wrote(cwd, "src/one.ts", "export const one = 1;\n");
      return look(cwd);
    });

  const contextOf = async (cwd: string): Promise<string> => {
    const lines: string[] = [];
    await runActivate({ cwd, argv: [], write: (line) => lines.push(line) });
    return lines.join("\n");
  };

  it("names the file in the report, so a reviewer sees what an agent may edit", async () => {
    const report = await openingTo([".claude/settings.json", "docs/**"], reportOf);

    expect(report).toContain("protect makes an exception: an agent may edit .claude/settings.json, docs/**");
  });

  it("tells the agent which files are open, and when one rulebook of several is among them", async () => {
    const settings = await openingTo([".claude/settings.json"], contextOf);
    const rulebook = await openingTo(["packages/app/trueup.config.ts"], contextOf);

    expect(settings).toContain("<open-to-agents>\n* .claude/settings.json\n</open-to-agents>");
    expect(settings).toContain("<rulebook>guarded");
    expect(rulebook).toContain("<rulebook>unguarded");
  });
});
