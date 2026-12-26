const levelOf = (node) => (/^h[1-6]$/.test(node.tagName ?? "") ? Number(node.tagName.slice(1)) : null);

const closedUnder = (heading) => ({
  type: "element",
  tagName: "details",
  properties: { class: "closed-section" },
  children: [{ type: "element", tagName: "summary", properties: {}, children: [heading] }],
});

export function closedSections({ level }) {
  return {
    name: "closed-sections",
    after(root, ctx) {
      if (!root.children.some((node) => levelOf(node) === level)) return;
      const children = [];
      let section = null;

      for (const node of root.children) {
        const own = levelOf(node);
        if (own !== null && own <= level) section = null;

        if (own === level) {
          section = closedUnder(node);
          children.push(section);
          continue;
        }
        (section?.children ?? children).push(node);
      }

      ctx.setField(root, "children", children);
    },
  };
}
