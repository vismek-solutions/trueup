import { defineMember } from "../../../../../../src/config/model.ts";

export default defineMember({
  allow: ["admin-app"],
  zones: [
    { name: "pages", patterns: ["pages/**"] },
    { name: "domain", patterns: ["domain/**"] },
  ],
});
