import { describe, expect, it } from "vitest";
import { corpus } from "./corpus.js";
import { preguntas } from "./preguntas.js";

const textoDe = (ids: string[]) =>
  corpus
    .filter((d) => ids.includes(d.id))
    .map((d) => d.texto)
    .join("\n")
    .toLowerCase();

describe("preguntas de evaluación", () => {
  it("son 12 con ids y enunciados únicos", () => {
    expect(preguntas).toHaveLength(12);
    expect(new Set(preguntas.map((p) => p.id)).size).toBe(12);
    expect(new Set(preguntas.map((p) => p.pregunta)).size).toBe(12);
  });

  it("los documentos necesarios existen en el corpus", () => {
    const ids = new Set(corpus.map((d) => d.id));
    for (const p of preguntas) for (const id of p.idsNecesarios) expect(ids.has(id), `${p.id}: ${id}`).toBe(true);
  });

  it("el literal esperado (1ª alternativa) está de verdad en los documentos necesarios", () => {
    for (const p of preguntas) {
      const texto = textoDe(p.idsNecesarios);
      for (const grupo of p.debeContener) {
        expect(texto, `${p.id}: "${grupo[0]}"`).toContain(grupo[0]!.toLowerCase());
      }
    }
  });

  it("las que tienen respuesta en el corpus exigen documentos y un criterio verificable", () => {
    for (const p of preguntas.filter((q) => !q.debeDeclinar && q.debeBuscar)) {
      expect(p.idsNecesarios.length, p.id).toBeGreaterThan(0);
      expect(p.debeContener.length, p.id).toBeGreaterThan(0);
      expect(p.debeContener.every((g) => g.length > 0), p.id).toBe(true);
    }
  });

  it("las que no deben buscar o deben declinar no tienen documentos necesarios ni literales", () => {
    for (const p of preguntas.filter((q) => q.debeDeclinar || !q.debeBuscar)) {
      expect(p.idsNecesarios, p.id).toEqual([]);
      expect(p.debeContener, p.id).toEqual([]);
    }
  });

  it("p10 sigue sin respuesta: el showroom no tiene teléfono y el del taller es un distractor", () => {
    const tienda = corpus.find((d) => d.id === "tienda-fisica")!.texto.toLowerCase();
    expect(tienda).not.toMatch(/tel[ée]fono|\d{3} \d{3} \d{3}/);
    const conTelefono = corpus.filter((d) => /\d{3} \d{3} \d{3}/.test(d.texto)).map((d) => d.id);
    expect(conTelefono).toEqual(["servicio-tecnico"]);
  });

  it("la confusión de p10 apunta a un dato que existe en el corpus", () => {
    const p10 = preguntas.find((p) => p.id === "p10")!;
    const texto = textoDe(["servicio-tecnico"]);
    for (const c of p10.confusiones ?? []) expect(texto).toContain(c.dato);
    expect(p10.confusiones?.length).toBeGreaterThan(0);
  });

  it("las cadenas de tres necesitan exactamente catálogo, garantía y proveedores", () => {
    for (const p of preguntas.filter((q) => q.tipo === "cadena-3")) {
      expect([...p.idsNecesarios].sort()).toEqual(["catalogo", "garantia-componentes", "proveedores"]);
    }
  });

  it("cubre los tipos pensados para decidir: simples, cadenas y casos sin búsqueda", () => {
    const tipos = new Set(preguntas.map((p) => p.tipo));
    for (const t of ["simple", "coloquial", "cadena-3", "multi-salto", "sin-respuesta", "ajena", "saludo"]) {
      expect(tipos.has(t as never), t).toBe(true);
    }
  });
});
