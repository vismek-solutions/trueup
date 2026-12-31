import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { discardTemporaryProjects, temporaryProject, yamlOf } from "../../support/fixtures.ts";
import { guardFor } from "../../support/guard.ts";

const ZONES = { zones: [{ name: "app", patterns: ["src/**"] }] };
const NEW_RULE = { use: "./rules/new.ts" };

const RULE = 'import { said } from "./helper.ts";\n\nexport const rule = { name: "r", guidance: said, check: () => [] };\n';

interface Answered {
  readonly systemMessage?: string;
  readonly hookSpecificOutput?: { readonly permissionDecision?: string };
}

afterEach(discardTemporaryProjects);

const answerTo = async (project: string, path: string): Promise<Answered> => {
  const { output } = await guardFor(project, project)({
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_input: { file_path: join(project, path), content: "export const added = 1;\n" },
  });
  return output === "" ? {} : JSON.parse(output);
};

const decisionsOn = async (project: string, paths: readonly string[]): Promise<readonly string[]> =>
  Promise.all(
    paths.map(
      async (path) => `${path} ${(await answerTo(project, path)).hookSpecificOutput?.permissionDecision ?? "none"}`,
    ),
  );

const asked = (paths: readonly string[]): readonly string[] => paths.map((path) => `${path} ask`);
const free = (paths: readonly string[]): readonly string[] => paths.map((path) => `${path} none`);

describe("a rule file that a trueup.yaml names", () => {
  const files = (root: object) => ({
    "trueup.yaml": yamlOf({ members: ["packages/*"], rules: [{ use: "./rules/held.ts" }, NEW_RULE], ...root }),
    "packages/lib/trueup.yaml": yamlOf({ ...ZONES, rules: [{ use: "./own.ts" }] }),
    "packages/lib/own.ts": RULE,
    "rules/held.ts": RULE,
    "rules/helper.ts": 'export const said = "Do not.";\n',
  });

  it("is protected, before it exists too, while a helper it imports is not", async () => {
    const held = ["rules/held.ts", "rules/new.ts", "packages/lib/own.ts"];
    const project = temporaryProject(files({}));

    expect(await decisionsOn(project, held)).toEqual(asked(held));
    expect(await decisionsOn(project, ["rules/helper.ts"])).toEqual(free(["rules/helper.ts"]));
  });

  it("is left open where protect makes an exception for it", async () => {
    const project = temporaryProject(files({ protect: { except: ["rules/**"] } }));

    expect(await decisionsOn(project, ["rules/held.ts", "rules/new.ts"])).toEqual(
      free(["rules/held.ts", "rules/new.ts"]),
    );
    expect(await decisionsOn(project, ["packages/lib/own.ts"])).toEqual(asked(["packages/lib/own.ts"]));
  });
});

describe("a trueup.yaml in a newer format", () => {
  it("still has the protected files held, and asks for an update", async () => {
    const project = temporaryProject({ "trueup.yaml": JSON.stringify({ format: 2 }) });
    const held = ["trueup.yaml", "trueup.baseline.json"];

    expect(await decisionsOn(project, held)).toEqual(asked(held));
    expect((await answerTo(project, "trueup.yaml")).systemMessage).toContain("Update trueup.");
  });
});

describe("an edit of a trueup.yaml that is not in force", () => {
  it("is asked about and told that trueup.config.ts counts", async () => {
    const project = temporaryProject({
      "trueup.config.ts": `export default ${JSON.stringify(ZONES)};\n`,
      "trueup.yaml": yamlOf(ZONES),
    });

    const answer = await answerTo(project, "trueup.yaml");

    expect(answer.hookSpecificOutput?.permissionDecision).toBe("ask");
    expect(answer.systemMessage).toContain("trueup.yaml is not in force: trueup.config.ts counts");
    expect(await answerTo(project, "src/a.ts")).toEqual({});
  });
});
