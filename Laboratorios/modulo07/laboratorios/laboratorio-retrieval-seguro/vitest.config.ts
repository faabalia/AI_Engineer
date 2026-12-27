import { configDefaults, defineConfig } from "vitest/config";

// Los tests rápidos, sin Docker: los de integración van aparte.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, "**/*.integration.test.ts"] },
});
