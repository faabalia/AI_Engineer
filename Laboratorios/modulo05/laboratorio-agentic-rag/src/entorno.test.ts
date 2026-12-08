import { describe, expect, it } from "vitest";
import { leerEntorno } from "./entorno.js";

const completo = {
  OPENAI_API_KEY: "k",
  OPENAI_BASE_URL: "http://x",
  MODELO: "m",
  MODELO_EMBEDDING: "e",
};

describe("leerEntorno", () => {
  it("devuelve la configuración cuando están todas las variables", () => {
    expect(leerEntorno(completo)).toEqual({
      apiKey: "k",
      baseUrl: "http://x",
      modelo: "m",
      modeloEmbedding: "e",
    });
  });

  it("lista todas las variables que faltan o están vacías", () => {
    expect(() => leerEntorno({ ...completo, MODELO: " ", OPENAI_API_KEY: undefined })).toThrow(
      "Faltan variables de entorno: OPENAI_API_KEY, MODELO",
    );
  });
});
