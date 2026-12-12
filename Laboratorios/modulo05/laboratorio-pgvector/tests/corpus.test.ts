import { describe, expect, it } from "vitest";
import { corpus, textoIndexable } from "../src/corpus.js";
import { documentoExtra } from "../src/documento-extra.js";

// Una fecha AAAA-MM-DD válida de verdad (rechaza, por ejemplo, 2026-02-30).
function fechaValida(f: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}

describe("corpus", () => {
  it("tiene entre 8 y 12 documentos", () => {
    expect(corpus.length).toBeGreaterThanOrEqual(8);
    expect(corpus.length).toBeLessThanOrEqual(12);
  });

  it("los ids son únicos", () => {
    const ids = corpus.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("todos los documentos tienen todos los campos rellenos", () => {
    for (const d of corpus) {
      expect(d.titulo.trim(), `titulo del ${d.id}`).not.toBe("");
      expect(d.fuente.trim(), `fuente del ${d.id}`).not.toBe("");
      expect(d.texto.trim(), `texto del ${d.id}`).not.toBe("");
    }
  });

  it("las fechas son AAAA-MM-DD válidas", () => {
    for (const d of corpus) {
      expect(fechaValida(d.fecha), `fecha del ${d.id}: ${d.fecha}`).toBe(true);
    }
  });

  it("cada texto tiene uno o dos párrafos", () => {
    for (const d of corpus) {
      const parrafos = d.texto.split("\n\n").filter((p) => p.trim() !== "");
      expect(parrafos.length, `párrafos del ${d.id}`).toBeGreaterThanOrEqual(1);
      expect(parrafos.length, `párrafos del ${d.id}`).toBeLessThanOrEqual(2);
    }
  });
});

describe("las trampas a propósito", () => {
  const versiones = corpus.filter((d) => /cancelación y bajas/i.test(d.titulo));

  it("hay dos versiones de la política de bajas, con fechas distintas", () => {
    expect(versiones).toHaveLength(2);
    expect(new Set(versiones.map((d) => d.fecha)).size).toBe(2);
  });

  it("las dos versiones dan datos distintos (30 días / 7 días)", () => {
    const [antigua, nueva] = [...versiones].sort((a, b) => a.fecha.localeCompare(b.fecha));
    expect(antigua.texto).toContain("30 días");
    expect(nueva.texto).toContain("7 días");
    expect(antigua.texto).not.toBe(nueva.texto);
  });

  it("hay un documento formal que evita el vocabulario coloquial", () => {
    const formal = corpus.find((d) => /desistimiento/i.test(d.titulo));
    expect(formal).toBeDefined();
    const texto = `${formal!.titulo} ${formal!.texto}`.toLowerCase();
    expect(texto).toContain("reintegro");
    expect(texto).not.toContain("devol");
    expect(texto).not.toContain("dinero");
  });
});

describe("documento extra", () => {
  it("NO está en el corpus (ni su id ni su título)", () => {
    expect(corpus.some((d) => d.id === documentoExtra.id)).toBe(false);
    expect(corpus.some((d) => d.titulo === documentoExtra.titulo)).toBe(false);
  });

  it("tiene el mismo formato que el resto", () => {
    expect(fechaValida(documentoExtra.fecha)).toBe(true);
    expect(documentoExtra.texto.trim()).not.toBe("");
  });
});

describe("textoIndexable", () => {
  it("une título y texto, para que los dos cuenten en el embedding", () => {
    const d = corpus[0];
    expect(textoIndexable(d)).toBe(`${d.titulo}\n${d.texto}`);
  });
});
