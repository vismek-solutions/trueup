# trueup docs

The documentation site, built with Astro and Starlight.

```sh
pnpm -C apps/docs dev
pnpm -C apps/docs build
```

Content lives in src/content/docs. The sidebar is declared in astro.config.mjs, so a new page needs an entry there as well as a file.

This app is deliberately not a member of the workspace rulebook. A docs site has no layering worth constraining, so the root rulebook covers it with a single docs zone that neither reaches the package nor is reachable from it. Astro's build time import names are declared as externals, and its generated directory is not walked.

## Where it is published

A push to main builds the site and deploys it to GitHub Pages:

```
https://vismek-solutions.github.io/trueup/
```

The workflow behind that lives in .github/workflows/pages.yml and enables Pages on the repository the first time it runs. The only setting a person has to touch is the repository being public.

The mutation reports on the testing page come from Stryker, which .github/workflows/mutation.yml runs every night on main. When that run passes, the site is built again with the new reports. A push to main during the day takes the reports of the last night.

- **A run started by hand is not published.** Its log shows the score. The next nightly run finds that result and publishes it, as long as the package has not changed since.
- **A local build has no reports.** The links to them lead nowhere there.

## Links carry a base path

That address ends in a path segment rather than a bare domain, so astro.config.mjs sets a matching base and every page URL starts with it. Astro leaves links inside a page alone, so the plugin in base-links.mjs adds the prefix while the page renders. Write a link from the site root and it comes out right:

```md
[Seams](/checks/seams/)
```

The plugin sees the body of a page and nothing else. Starlight prints a hero action link from the frontmatter exactly as written, so make that one relative, with no leading slash:

```yaml
hero:
  actions:
    - text: Getting started
      link: start/getting-started/
```

Both forms work unchanged in the dev server, which serves under the same base.

Moving the site to its own domain means dropping the base and the plugin, and making those hero links absolute again.

## A broken link fails the build

After the last page is written, link-check.mjs follows every link into this site. It stops the build when a page or a heading is missing, and names the page that holds the link. The dev server does not check links, so run a build after you rename a heading.

The mutation reports are left out, because the workflow adds them to the finished site. Another page that arrives that way needs an entry beside them in astro.config.mjs.
