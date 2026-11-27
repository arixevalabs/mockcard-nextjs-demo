/**
 * Vitest config: loads .env (when present), resolves the "@/" alias like Next.js does, and gives each
 * test file its own in-memory database.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    env: { ...loadEnv("test", process.cwd(), ""), DEMO_DB_PATH: ":memory:" },
    testTimeout: 60_000,
  },
});
