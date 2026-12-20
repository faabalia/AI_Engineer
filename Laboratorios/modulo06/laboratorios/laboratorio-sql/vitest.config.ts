import { defineConfig } from "vitest/config";

// Tests unitarios: no necesitan Docker, base de datos ni LLM.
// Las variables son de mentira: los módulos las exigen al importarse, pero ninguna conexión real se abre.
export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    env: {
      OPENAI_API_KEY: "clave-de-mentira",
      OPENAI_BASE_URL: "http://localhost:1/v1",
      DATABASE_URL: "postgresql://nadie:nadie@localhost:1/nada",
      MODELO: "fast",
    },
  },
});
