import { mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../../../src/cli/main.ts";
import { nowhere } from "../../support/fixtures.ts";
import { wrote } from "../../support/repository.ts";

const PACKAGES = ["packages/web", "packages/lib", "packages/core", "packages/admin", "packages/admin/app"];

const BUILT = { exports: { ".": "./dist/index.js", "./theme.css": "./theme.css" } };

const workspaceIn = (root: string, files: Readonly<Record<string, string>>): void => {
  const rulebook = { members: PACKAGES, protect: { except: ["docs/**"] } };
  wrote(root, "trueup.config.ts", `export default ${JSON.stringify(rulebook)};\n`);

  for (const directory of PACKAGES) {
    const name = `@shop/${basename(directory)}`;
    const zones = [{ name: "src", patterns: ["src/**"] }];
    wrote(root, `${directory}/package.json`, JSON.stringify({ name, type: "module", ...BUILT }));
    wrote(root, `${directory}/trueup.config.ts`, `export default ${JSON.stringify({ zones })};\n`);
    wrote(root, `${directory}/src/index.ts`, "export const made = 1;\n");
    wrote(root, `${directory}/dist/index.js`, "export const made = 1;\n");
    wrote(root, `${directory}/theme.css`, "body { margin: 0; }\n");

    const link = join(root, "node_modules", name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(join(root, directory), link);
  }

  for (const [file, text] of Object.entries(files)) wrote(root, file, text);
};

const noticesWith = (files: Readonly<Record<string, string>>): Promise<string[]> =>
  nowhere(async (made) => {
    // the resolver answers with real paths, and the temporary folder of macOS stands behind a link
    const cwd = realpathSync(made);
    workspaceIn(cwd, files);

    const lines: string[] = [];
    await runCli({ cwd, argv: [], write: (text) => lines.push(...text.split("\n")) });
    return lines.filter((line) => line.startsWith("notice"));
  });

const OPENED = "notice    protect makes an exception: an agent may edit docs/**";

describe("an import of a package by a name that leads to its build output", () => {
  it("is named in one notice for the whole run, beside the notices the run already had", async () => {
    const notices = await noticesWith({
      "packages/web/src/index.ts": 'import "@shop/lib";\nimport "@shop/core";\n',
      "packages/web/src/again.ts": 'import type { made } from "@shop/lib";\nexport type Made = typeof made;\n',
      "packages/admin/src/index.ts": 'export { made } from "@shop/app";\n',
    });

    expect(notices).toEqual([
      "notice    imports of app, core, or lib lead to files this run does not read, such as packages/admin/app/dist/index.js, so no rule judges them. Map each package name to its source under paths in tsconfig.json.",
      OPENED,
    ]);
  });

  it("goes unnamed once it leads to the source, as do files no rule was ever meant to judge", async () => {
    const notices = await noticesWith({
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@shop/lib": ["./packages/lib/src/index.ts"] } } }),
      "packages/web/src/index.ts": 'import "@shop/lib";\nimport "@shop/core/theme.css";\nimport "../dist/index.js";\n',
      "packages/admin/node_modules/left/index.js": "export const left = 1;\n",
      "packages/admin/app/src/index.ts": 'import "left";\n',
    });

    expect(notices).toEqual([OPENED]);
  });
});
