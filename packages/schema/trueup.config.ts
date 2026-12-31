import { defineMember } from "../trueup/src/config/model.ts";

export default defineMember({
  zones: [
    { name: "test", patterns: ["test/**"], role: "tests" },
    { name: "shared", patterns: ["src/shared/**"] },
    { name: "intent", patterns: ["src/intent/**"] },
    { name: "config", patterns: ["src/config/**"] },
    { name: "api", patterns: ["src/index.ts"], role: "api" },
  ],
  boundaries: [
    { from: "shared", allow: [] },
    { from: "intent", allow: ["shared"] },
    { from: "config", allow: ["shared"] },
  ],
});
