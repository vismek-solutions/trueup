import { describe, expect, it } from "vitest";
import { memberNamer } from "../../../src/cli/init/names.ts";

const namesFor = (...folders: readonly string[]): readonly string[] => folders.map(memberNamer(folders));

describe("naming the packages of a workspace", () => {
  it("keeps the folder name where no other package has it", () => {
    expect(namesFor("apps/site", "packages/lib", "tools")).toEqual(["site", "lib", "tools"]);
    expect(namesFor("apps/site", "packages/web/app", "packages/admin/app")).toEqual(["site", "web-app", "admin-app"]);
  });

  it("puts as many folders in front of a shared name as it takes to tell the packages apart", () => {
    expect(namesFor("apps/api", "packages/api")).toEqual(["apps-api", "packages-api"]);
    expect(namesFor("red/web/app", "blue/web/app", "blue/admin/app")).toEqual([
      "red-web-app",
      "blue-web-app",
      "blue-admin-app",
    ]);
    expect(namesFor("x/red/web/app", "x/blue/web/app")).toEqual(["red-web-app", "blue-web-app"]);
    expect(namesFor("a/app", "b/c/app", "x/c/app")).toEqual(["a-app", "b-c-app", "x-c-app"]);
    expect(namesFor("app", "packages/app")).toEqual(["app", "packages-app"]);
  });

  it("never gives a name that another package already has", () => {
    expect(namesFor("web/app", "red/app", "x/red-app")).toEqual(["web-app", "red-app-2", "red-app"]);
    expect(namesFor("red-web/app", "red/web/app", "x/web-app", "x/red-web-app-2")).toEqual([
      "red-web-app",
      "red-web-app-3",
      "web-app",
      "red-web-app-2",
    ]);
    expect(namesFor("packages/web/app", "packages/admin/app", "libs/web-app")).toEqual([
      "packages-web-app",
      "packages-admin-app",
      "web-app",
    ]);
    expect(namesFor("k/a-b/c", "k/x/c", "k/a/b-c", "l/x/b-c")).toEqual(["a-b-c", "x-c", "k-a-b-c", "l-x-b-c"]);
  });
});
