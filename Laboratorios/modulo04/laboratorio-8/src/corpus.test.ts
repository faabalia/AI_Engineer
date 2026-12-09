import { describe, expect, it } from "vitest";
import { titularesADocumentos } from "./corpus.js";

describe("titularesADocumentos", () => {
  it("usa el texto como contenido y guarda id y categoría como metadatos", () => {
    const [doc] = titularesADocumentos([{ id: 3, texto: "Hola", categoria: "gente" }]);
    expect(doc?.pageContent).toBe("Hola");
    expect(doc?.metadata).toEqual({ id: 3, categoria: "gente" });
  });

  it("descarta titulares vacíos", () => {
    expect(titularesADocumentos([{ id: 1, texto: "  ", categoria: "x" }])).toEqual([]);
  });
});
