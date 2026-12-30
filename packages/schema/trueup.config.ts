import { defineMember } from "../trueup/src/config/model.ts";

export default defineMember({
  zones: [
    { name: "test", patterns: ["test/**"], role: "tests" },
    { name: "intent", patterns: ["src/intent/**"] },
    { name: "api", patterns: ["src/index.ts"], role: "api" },
  ],
  boundaries: [{ from: "intent", allow: [] }],
});
