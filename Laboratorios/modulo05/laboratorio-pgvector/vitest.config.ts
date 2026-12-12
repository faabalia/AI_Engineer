import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Los tests de pgvector comparten la base rag_test y la vacían: no pueden
    // ejecutarse a la vez. Son pocos y rápidos, así que se ejecutan uno tras otro.
    fileParallelism: false,
    // Se ejecuta antes de cada archivo de test: simula el módulo que habla con
    // el modelo, para que ningún test pueda llamarlo de verdad.
    setupFiles: ["tests/setup.ts"],
    // Se ejecuta una vez: crea la base de pruebas rag_test si hace falta.
    globalSetup: ["tests/global-setup.ts"],
  },
});
