import { configDefaults, defineConfig } from "vitest/config";

// `npm test`: solo tests unitarios (sin Docker). Los de integración van aparte.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, "**/*.integration.test.ts"] },
});
