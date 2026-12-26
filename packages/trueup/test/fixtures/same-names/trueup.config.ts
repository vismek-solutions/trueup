import { defineConfig } from "../../../src/config/model.ts";

export default defineConfig({
  members: ["packages/*/*"],
  memberNames: {
    "packages/admin/app": "admin-app",
    "packages/web/app": "web-app",
  },
});
