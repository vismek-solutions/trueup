import { defineMember } from "../../../../../../src/config/model.ts";

export default defineMember({
  zones: [
    { name: "pages", patterns: ["pages/**"] },
    { name: "domain", patterns: ["domain/**"] },
  ],
});
