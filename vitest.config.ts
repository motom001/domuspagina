import { testDefaults } from "@basis-app/tooling/vitest";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { ...testDefaults, include: ["{shared,server,website,src}/**/*.test.{ts,tsx}"] },
});
