import { defineRule } from "../../../../../src/claims/custom.ts";
import { defineMember } from "../../../../../src/config/model.ts";

export default defineMember({
  zones: [{ name: "app", patterns: ["**"] }],
  rules: [
    defineRule("names-the-files-it-sees", (project) =>
      project.files.map((file) => ({ message: project.relative(file), severity: "warning" as const })),
    ),
  ],
});
