// @ts-check
import { satteri } from "@astrojs/markdown-satteri";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { baseLinks } from "./base-links.mjs";
import { closedSections } from "./closed-sections.mjs";
import { linkCheck } from "./link-check.mjs";

const site = "https://vismek-solutions.github.io";
const base = "/trueup";

export default defineConfig({
  site,
  base,
  markdown: { processor: satteri({ hastPlugins: [baseLinks({ base }), closedSections({ level: 3 })] }) },
  integrations: [
    starlight({
      title: "trueup",
      description:
        "You decide how a TypeScript project is built. trueup holds coding agents to it.",
      customCss: ["./src/styles/custom.css"],
      components: { MarkdownContent: "./src/components/ReadingModes.astro" },
      lastUpdated: true,
      social: [
        {
          icon: "github",
          label: "Source on GitHub",
          href: "https://github.com/vismek-solutions/trueup",
        },
        {
          icon: "npm",
          label: "Package on npm",
          href: "https://www.npmjs.com/package/@vismek-solutions/trueup",
        },
      ],
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      sidebar: [
        {
          label: "Start here",
          items: [
            { label: "What this is", link: "/" },
            { label: "Getting started", link: "/start/getting-started/" },
            { label: "Reading a report", link: "/start/reports/" },
          ],
        },
        {
          label: "Concepts",
          items: [
            { label: "Zones", link: "/concepts/zones/" },
            { label: "Boundaries", link: "/concepts/boundaries/" },
            { label: "Monorepos", link: "/concepts/monorepos/" },
          ],
        },
        {
          label: "Checks",
          items: [
            { label: "The full list", link: "/checks/" },
            { label: "Sibling directories", link: "/checks/isolation/" },
            { label: "Seams", link: "/checks/seams/" },
            { label: "Where files belong", link: "/checks/placement/" },
            { label: "The same thing twice", link: "/checks/duplication/" },
            { label: "The prose you ship", link: "/checks/prose/" },
            { label: "Rules you write", link: "/checks/custom-rules/" },
          ],
        },
        {
          label: "Feature promises",
          items: [
            { label: "What a feature promises", link: "/checks/intents/" },
            { label: "When a promise changes", link: "/checks/promise-changes/" },
          ],
        },
        {
          label: "Working with an agent",
          items: [
            { label: "Blocking a bad edit", link: "/agents/guard/" },
            { label: "Protecting the rules", link: "/agents/protection/" },
            { label: "Teaching the agent", link: "/agents/instructions/" },
            { label: "Starting on existing code", link: "/agents/baseline/" },
          ],
        },
        {
          label: "Alongside other tools",
          items: [
            { label: "Your existing linter", link: "/integrations/linters/" },
            { label: "Compared to fallow", link: "/integrations/fallow/" },
          ],
        },
        {
          label: "Reference",
          items: [
            { label: "Configuration", link: "/reference/config/" },
            { label: "Move to trueup.yaml", link: "/reference/move-to-yaml/" },
            { label: "How trueup is tested", link: "/reference/testing/" },
          ],
        },
      ],
    }),
    // the pages workflow adds the mutation reports to the finished site
    linkCheck({ site, base, addedLater: ["mutation-trueup/", "mutation-intents/"] }),
  ],
});
