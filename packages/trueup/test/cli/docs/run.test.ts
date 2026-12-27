import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runDocs } from "../../../src/cli/docs/run.ts";

const GUIDES = fileURLToPath(new URL("../../fixtures/guides", import.meta.url));

const LIST = `  checks/placement        Where code belongs.
  concepts/zones          Naming the parts.
  index                   What it does and why.
`;

const ZONES = "# Zones\n\nA zone holds files.\n";

const MORE = "There is more on this page. trueup docs <topic> prints each of these:";

const capture = (argv: readonly string[], directory = GUIDES): { code: number; output: string } => {
  let output = "";
  const code = runDocs({ cwd: GUIDES, argv, write: (line) => (output += `${line}\n`) }, directory);
  return { code, output };
};

describe("the docs command", () => {
  it("lists every page with a line about it, and no other file", () => {
    expect(capture([])).toEqual({ code: 0, output: `trueup docs <topic> prints one of these pages.\n\n${LIST}` });
  });

  it("prints one page when a topic names it, and names its closed sections", () => {
    expect(capture(["zones"])).toEqual({ code: 0, output: ZONES });
    expect(capture(["placement"])).toEqual({
      code: 0,
      output: `# Placement

Where a file goes.

## Directory size

Twelve files.

${MORE}

  checks/placement#flat-folders
`,
    });
  });

  it("prints the section that explains a claim, and names the page beside its closed sections", () => {
    expect(capture(["no-folder-is-full"])).toEqual({
      code: 0,
      output: `# Placement

## Directory size

Twelve files.

${MORE}

  checks/placement#flat-folders
  checks/placement
`,
    });
    expect(capture(["placement#flat-folders"]).output).toBe(
      `# Placement\n\n### Flat folders\n\nForty.\n\n${MORE}\n\n  checks/placement\n`,
    );
  });

  it("lists the places when a term appears in more than one", () => {
    expect(capture(["files"])).toEqual({
      code: 0,
      output: `files appears in 2 places, so name one of them:

  checks/placement#directory-size
  concepts/zones
`,
    });
  });

  it("answers every topic of one call, and ends with the ones no page covers", () => {
    expect(capture(["zones", "index"])).toEqual({
      code: 0,
      output: `${ZONES}\n# What trueup is\n\nA checker.\n`,
    });
    expect(capture(["nowhere", "zones", "nor-here"])).toEqual({
      code: 4,
      output: `${ZONES}\nno page covers nowhere\nno page covers nor-here\n\n${LIST}`,
    });
    expect(capture(["nowhere"])).toEqual({ code: 4, output: `no page covers nowhere\n\n${LIST}` });
  });

  it("says where it looked when the guides did not ship", () => {
    expect(capture(["zones"], "/no/guides")).toEqual({
      code: 1,
      output:
        "the guides did not ship with this install, so there is nothing to print\n  looked in /no/guides\n",
    });
  });
});
