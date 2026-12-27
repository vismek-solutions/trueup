import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  include: ["src", "test"],
  zones: [
    { name: "spec", patterns: ["test/**"], role: "tests" },
    { name: "shared", patterns: ["src/shared/**"], shared: true },
    { name: "cart", patterns: ["src/cart/**"] },
    { name: "orders", patterns: ["src/orders/**"] },
  ],
  readerships: true,
  colocation: true,
  testInternals: true,
});
