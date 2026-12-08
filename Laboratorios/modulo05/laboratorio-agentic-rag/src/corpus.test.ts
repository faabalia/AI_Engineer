import { describe, expect, it } from "vitest";
import { corpus } from "./corpus.js";

const porId = (id: string) => {
  const doc = corpus.find((d) => d.id === id);
  if (!doc) throw new Error(`No existe el documento ${id}`);
  return doc;
};

describe("corpus", () => {
  it("tiene entre 8 y 12 documentos", () => {
    expect(corpus.length).toBeGreaterThanOrEqual(8);
    expect(corpus.length).toBeLessThanOrEqual(12);
  });

  it("tiene ids únicos", () => {
    const ids = corpus.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("todos los campos están rellenos y la fecha es ISO", () => {
    for (const doc of corpus) {
      expect(doc.titulo.trim(), doc.id).not.toBe("");
      expect(doc.fuente.trim(), doc.id).not.toBe("");
      expect(doc.texto.trim(), doc.id).not.toBe("");
      expect(doc.fecha, doc.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("los textos son cortos (uno o dos párrafos)", () => {
    for (const doc of corpus) {
      expect(doc.texto.length, doc.id).toBeLessThan(700);
      expect(doc.texto.includes("\n\n"), doc.id).toBe(false);
    }
  });

  it("la cadena de tres documentos está enlazada: catálogo -> garantía -> proveedores", () => {
    // Eslabón 1: el catálogo dice qué proveedor tiene la bomba de la Norte Dúo.
    expect(porId("catalogo").texto).toMatch(/Norte Dúo.*bomba.*Hidrovelo/);
    // Eslabón 2: la garantía de esa pieza está en otro documento.
    expect(porId("garantia-componentes").texto).toMatch(/bombas de Hidrovelo.*36 meses/);
    // Eslabón 3: dónde fabrica ese proveedor está en un tercero.
    expect(porId("proveedores").texto).toMatch(/Hidrovelo.*fabrica en Zaragoza/);
  });

  it("ningún documento aislado responde a la cadena completa", () => {
    for (const doc of corpus) {
      const tieneGarantia = /36 meses/.test(doc.texto);
      const tieneCiudad = /Zaragoza/.test(doc.texto);
      const tieneModelo = /Norte Dúo/.test(doc.texto);
      expect([tieneGarantia, tieneCiudad, tieneModelo].filter(Boolean).length, doc.id).toBeLessThan(2);
    }
  });

  it("el documento de desistimiento es formal y no usa el vocabulario coloquial", () => {
    const texto = porId("desistimiento").texto.toLowerCase();
    expect(texto).toContain("desistimiento");
    expect(texto).toContain("reembolso");
    expect(texto).not.toContain("devolver el dinero");
    expect(texto).not.toContain("devolvéis");
  });
});
