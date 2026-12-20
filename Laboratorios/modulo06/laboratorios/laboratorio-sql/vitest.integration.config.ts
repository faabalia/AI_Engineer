import { defineConfig } from "vitest/config";

// Tests de integración: necesitan el Postgres de Docker (docker compose up -d --wait) con datos.sql cargado.
// Usan DATABASE_URL del .env (rol lector). No llaman al LLM.
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 15000,
    fileParallelism: false,
  },
});
