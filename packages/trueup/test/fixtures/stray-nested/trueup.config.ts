export default {
  zones: [{ name: "app", patterns: ["src/**"], roles: "api" }],
  isolate: [{ siblings: "src/*", excpt: ["_shared"] }, { siblings: "src/app/*", except: [{ shared: "_kit", alow: [] }] }],
  text: { files: ["docs/**/*.md"], maxSentenceWord: 30 },
  protect: { path: ["CLAUDE.md"] },
};
