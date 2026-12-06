import { describe, expect, it } from "vitest";
import { crearEmbeddings, dimensionesDe } from "./almacen.js";
import { leerConfig } from "./config.js";

describe("dimensionesDe", () => {
  it("devuelve la longitud de los vectores", () => {
    expect(dimensionesDe([new Array(1536).fill(0), new Array(1536).fill(1)])).toBe(1536);
  });

  it("falla si no hay vectores", () => {
    expect(() => dimensionesDe([])).toThrow(/No hay vectores/);
  });
});

describe("crearEmbeddings", () => {
  it("pide los vectores como float (el base64 por defecto da vectores basura con el proxy)", () => {
    const e = crearEmbeddings(leerConfig({ OPENAI_API_KEY: "k" }));
    expect(e.encodingFormat).toBe("float");
    expect(e.model).toBe("embed");
  });
});
