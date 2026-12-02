import { defineConfig } from "vitest/config";

/** Unit tests only; live-database tests run via vitest.integration.config.mts. */
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "eval/**/*.test.ts"],
    exclude: ["**/*.int.test.ts", "node_modules/**"],
  },
});
