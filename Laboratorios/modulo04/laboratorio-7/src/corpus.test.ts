import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cargarCorpus, cargarIndice, categoriasDe } from "./corpus.js";

const datos = join(import.meta.dirname, "../datos");

describe("corpus real (datos/)", () => {
  it("carga 30 textos, 5 por categoría, con metadatos", async () => {
    const docs = await cargarCorpus(datos);
    expect(docs).toHaveLength(30);
    const porCategoria = new Map<string, number>();
    for (const d of docs) {
      expect(d.pageContent.length).toBeGreaterThan(400);
      expect(d.metadata).toEqual({
        categoria: expect.any(String),
        titulo: expect.any(String),
        archivo: expect.stringMatching(/\.txt$/),
      });
      porCategoria.set(d.metadata.categoria, (porCategoria.get(d.metadata.categoria) ?? 0) + 1);
    }
    expect(porCategoria.size).toBe(6);
    expect([...porCategoria.values()].every((n) => n === 5)).toBe(true);
  });

  it("categoriasDe devuelve las categorías sin repetir", async () => {
    const cats = categoriasDe(await cargarIndice(datos));
    expect(cats.sort()).toEqual(["cocina", "deporte", "finanzas", "salud", "tecnologia", "viajes"]);
  });
});

describe("cargarIndice con datos inválidos", () => {
  it("rechaza entradas incompletas", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lab7-"));
    await writeFile(join(dir, "indice.json"), JSON.stringify([{ archivo: "a.txt", categoria: "x" }]));
    await expect(cargarIndice(dir)).rejects.toThrow(/entrada 0/);
  });

  it("rechaza un índice que no es un array", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lab7-"));
    await writeFile(join(dir, "indice.json"), "{}");
    await expect(cargarIndice(dir)).rejects.toThrow(/array/);
  });
});
