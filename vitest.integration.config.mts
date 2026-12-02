import { defineConfig } from "vitest/config";

/** Runs against the live Supabase project using the accounts in .env.test.local. */
export default defineConfig({
  test: {
    include: ["src/**/*.int.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
