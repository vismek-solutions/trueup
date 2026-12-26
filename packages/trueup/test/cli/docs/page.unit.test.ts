import { describe, expect, it } from "vitest";
import { pageFrom } from "../../../src/cli/docs/page.ts";

describe("reading a page", () => {
  it("takes the title and description out of the frontmatter", () => {
    const page = pageFrom("checks/seams", "---\ntitle: Seams\ndescription: What leaks.\n---\n\nThe body.\n");

    expect(page).toMatchObject({
      title: "Seams",
      description: "What leaks.",
      sections: [{ anchor: "", level: 1, text: "The body." }],
    });
  });

  it("keeps a page that has no frontmatter whole", () => {
    expect(pageFrom("loose", "Just prose.\n").sections).toEqual([
      { anchor: "", level: 1, text: "Just prose." },
    ]);
  });

  it("takes the claims a page says it explains, with the section when one is named", () => {
    const source =
      "---\ntitle: Placement\nclaims:\n  - no-test-reaches-an-internal\n  - no-export-exists-only-for-a-test#exports-for-a-test\ndescription: Where.\n---\n\nThe body.\n";

    expect(pageFrom("checks/placement", source)).toMatchObject({
      claims: [
        { name: "no-test-reaches-an-internal", anchor: "" },
        { name: "no-export-exists-only-for-a-test", anchor: "exports-for-a-test" },
      ],
      description: "Where.",
    });
  });

  it("leaves the claims empty for a page that names none", () => {
    expect(pageFrom("loose", "---\ntitle: Loose\n---\n\nProse.\n").claims).toEqual([]);
  });
});

describe("the sections of a page", () => {
  it("start at each heading, under the anchor the site gives it", () => {
    const source =
      "Opening.\n\n## Colocation: code with only one customer\n\nFirst.\n\n### What isn't counted\n\nSecond.\n";

    expect(pageFrom("loose", source).sections).toEqual([
      { anchor: "", level: 1, text: "Opening." },
      {
        anchor: "colocation-code-with-only-one-customer",
        level: 2,
        text: "## Colocation: code with only one customer\n\nFirst.",
      },
      { anchor: "what-isnt-counted", level: 3, text: "### What isn't counted\n\nSecond." },
    ]);
  });

  it("do not start inside a code block, and start again after it", () => {
    const source =
      "````md\n```sh\n## Not one\n```\n## Not one either\n````\n\n  ~~~\n## Nor this\n  ~~~\n\n## One\n";

    expect(pageFrom("loose", source).sections.map(({ anchor }) => anchor)).toEqual(["", "one"]);
  });
});
