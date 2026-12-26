import { defineConfig } from "vitest/config";

// `npm run test:integracion`: necesita Postgres levantado (docker compose up -d) y DATABASE_URL en .env.
export default defineConfig({
  test: { include: ["src/**/*.integration.test.ts"] },
});
