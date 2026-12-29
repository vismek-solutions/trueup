import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const valuesOf = (html, pattern) => [...html.matchAll(pattern)].map(([, value]) => value);

function readPages(folder) {
  const files = readdirSync(folder, { recursive: true }).filter((file) => file.endsWith(".html"));
  return new Map(
    files.map((file) => {
      const html = readFileSync(join(folder, file), "utf8");
      return [file, { links: valuesOf(html, /<a\b[^>]*? href="?([^"\s>]+)/g), ids: new Set(valuesOf(html, / id="?([^"\s>]+)/g)) }];
    }),
  );
}

export function linkCheck({ site, base, addedLater }) {
  const home = new URL(`${base}/`, site);

  const problemWith = (url, { folder, pages }) => {
    if (!url.pathname.startsWith(home.pathname)) return "leads out of the guides";

    const path = url.pathname.slice(home.pathname.length);
    if (addedLater.includes(path)) return null;

    const page = pages.get(path) ?? pages.get(join(path, "index.html"));
    if (page === undefined) return statSync(join(folder, path), { throwIfNoEntry: false })?.isFile() ? null : "leads to no page";

    const heading = decodeURIComponent(url.hash.slice(1));
    return heading === "" || page.ids.has(heading) ? null : "leads to no heading";
  };

  return {
    name: "link-check",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const folder = fileURLToPath(dir);
        const pages = readPages(folder);
        const links = [...pages].flatMap(([file, page]) => page.links.map((href) => ({ file, href, url: new URL(href, new URL(file, home)) })));
        const own = links.filter(({ url }) => url.origin === home.origin);

        const broken = own.flatMap(({ file, href, url }) => {
          const problem = problemWith(url, { folder, pages });
          return problem === null ? [] : [`${file}: ${href} ${problem}`];
        });
        if (broken.length > 0) throw new Error(`these links are broken:\n${broken.join("\n")}`);

        logger.info(`${own.length} links on ${pages.size} pages lead somewhere`);
      },
    },
  };
}
