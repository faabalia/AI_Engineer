import { describe, expect, it } from "vitest";
import { leerConfig } from "./config.js";

describe("leerConfig", () => {
  it("falla sin API key", () => {
    expect(() => leerConfig({})).toThrow(/OPENAI_API_KEY/);
  });

  it("aplica valores por defecto", () => {
    const c = leerConfig({ OPENAI_API_KEY: "k" });
    expect(c.modeloEmbedding).toBe("embed");
    expect(c.qdrantUrl).toBe("http://localhost:6333");
    expect(c.coleccion).toBe("titulares-lab8");
  });
});
