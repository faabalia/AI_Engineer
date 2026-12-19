import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { corpus } from "../src/corpus.js";

const preguntas: { tipo: string; docs_esperados: number[] }[] = JSON.parse(
  readFileSync(new URL("../preguntas.json", import.meta.url), "utf8"),
);

describe("preguntas.json", () => {
  it("tiene 3 vagas, 3 con código, 2 repartidas y 2 bien formuladas", () => {
    const cuenta = (t: string) => preguntas.filter((p) => p.tipo === t).length;
    expect(preguntas).toHaveLength(10);
    expect([cuenta("vaga"), cuenta("codigo"), cuenta("repartida"), cuenta("bien_formulada")]).toEqual([3, 3, 2, 2]);
  });

  it("solo referencia documentos que existen en el corpus", () => {
    const ids = new Set(corpus.map((d) => d.id));
    for (const p of preguntas) {
      expect(p.docs_esperados.length).toBeGreaterThan(0);
      for (const id of p.docs_esperados) expect(ids.has(id)).toBe(true);
    }
  });
});

describe("corpus", () => {
  it("tiene entre 20 y 30 documentos con campos válidos", () => {
    expect(corpus.length).toBeGreaterThanOrEqual(20);
    expect(corpus.length).toBeLessThanOrEqual(30);
    for (const d of corpus) {
      expect(d.titulo.length).toBeGreaterThan(0);
      expect(d.texto.length).toBeGreaterThan(0);
      expect(d.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("tiene ids únicos", () => {
    expect(new Set(corpus.map((d) => d.id)).size).toBe(corpus.length);
  });

  it("incluye productos con códigos casi idénticos", () => {
    const texto = corpus.map((d) => d.texto).join(" ");
    for (const codigo of ["BK-220", "BK-225", "SKU-LUZ310", "SKU-LUZ301"]) {
      expect(texto).toContain(codigo);
    }
  });
});
