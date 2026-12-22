import { defineMember } from "../trueup/src/config/model.ts";

export default defineMember({
  zones: [
    { name: "test", patterns: ["test/**"], role: "tests" },
    { name: "intent", patterns: ["src/intent/**"] },
    { name: "evidence", patterns: ["src/evidence/**"] },
    { name: "status", patterns: ["src/status/**"] },
    { name: "adapters", patterns: ["src/adapters/**"] },
    { name: "cli", patterns: ["src/cli/**"], role: "wiring" },
    { name: "api", patterns: ["src/index.ts", "src/reporter.ts"], role: "api" },
    { name: "tooling", patterns: ["vitest.config.ts"], role: "wiring" },
  ],
  boundaries: [
    { from: "intent", allow: [] },
    { from: "evidence", allow: [] },
    { from: "status", allow: ["intent", "evidence"] },
    { from: "adapters", allow: ["evidence"] },
    { from: "cli", allow: ["intent", "evidence", "status", "adapters"] },
  ],
});
