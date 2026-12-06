import { describe, expect, it } from "vitest";
import { leerConfig } from "./config.js";

describe("leerConfig", () => {
  it("aplica los valores por defecto", () => {
    const c = leerConfig({ OPENAI_API_KEY: "k" });
    expect(c).toEqual({
      apiKey: "k",
      baseUrl: "https://ai.commitacademy.io/v1",
      modeloEmbedding: "embed",
      qdrantUrl: "http://localhost:6333",
      coleccion: "textos-lab7",
    });
  });

  it("respeta lo que viene en el entorno", () => {
    const c = leerConfig({
      OPENAI_API_KEY: "k",
      OPENAI_BASE_URL: "http://proxy/v1",
      EMBEDDING_MODEL: "embed-x",
      QDRANT_URL: "http://q:1",
      COLLECTION: "otra",
    });
    expect(c).toMatchObject({ baseUrl: "http://proxy/v1", modeloEmbedding: "embed-x", qdrantUrl: "http://q:1", coleccion: "otra" });
  });

  it("MODELO tiene prioridad sobre EMBEDDING_MODEL", () => {
    expect(leerConfig({ OPENAI_API_KEY: "k", MODELO: "a", EMBEDDING_MODEL: "b" }).modeloEmbedding).toBe("a");
    expect(leerConfig({ OPENAI_API_KEY: "k", EMBEDDING_MODEL: "b" }).modeloEmbedding).toBe("b");
  });

  it("falla si falta la clave o está en blanco", () => {
    expect(() => leerConfig({})).toThrow(/OPENAI_API_KEY/);
    expect(() => leerConfig({ OPENAI_API_KEY: "  " })).toThrow(/OPENAI_API_KEY/);
  });

  it("trata las variables vacías como ausentes", () => {
    expect(leerConfig({ OPENAI_API_KEY: "k", EMBEDDING_MODEL: "" }).modeloEmbedding).toBe("embed");
  });
});
