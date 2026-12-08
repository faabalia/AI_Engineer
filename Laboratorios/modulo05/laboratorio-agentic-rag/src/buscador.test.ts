import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { crearBuscador } from "./buscador.js";
import type { Documento } from "./corpus.js";
import { cargarOConstruirIndice, construirIndice, indiceVigente, type Embedder } from "./indice.js";

const doc = (id: string, texto: string): Documento => ({
  id,
  titulo: `Título ${id}`,
  fuente: `${id}.md`,
  fecha: "2026-01-01",
  texto,
});
const corpus = [doc("a", "alfa"), doc("b", "beta"), doc("c", "gamma")];

// Embedder falso y determinista: cada palabra clave activa una dimensión.
const falso: Embedder = async (textos) =>
  textos.map((t) => [/alfa/.test(t) ? 1 : 0, /beta/.test(t) ? 1 : 0, /gamma/.test(t) ? 1 : 0]);

describe("construirIndice", () => {
  it("embebe todo el corpus en una sola llamada", async () => {
    const embed = vi.fn(falso);
    const indice = await construirIndice(corpus, embed, "m1");
    expect(embed).toHaveBeenCalledTimes(1);
    expect(indice.modelo).toBe("m1");
    expect(indice.documentos.map((d) => d.id)).toEqual(["a", "b", "c"]);
  });
  it("falla si llegan menos vectores de los pedidos", async () => {
    await expect(construirIndice(corpus, async () => [[1]], "m")).rejects.toThrow("llegaron 1");
  });
});

describe("crearBuscador", () => {
  it("devuelve los k más parecidos, ordenados, con todos los campos y la similitud", async () => {
    const indice = await construirIndice(corpus, falso, "m");
    const search = crearBuscador(corpus, indice, falso);
    const res = await search("alfa", 2);
    expect(res).toHaveLength(2);
    expect(res[0]).toMatchObject({ id: "a", titulo: "Título a", fuente: "a.md", fecha: "2026-01-01", texto: "alfa" });
    expect(res[0]!.similitud).toBeGreaterThan(res[1]!.similitud);
  });
  it("k mayor que el corpus devuelve todo y k=0 devuelve vacío", async () => {
    const indice = await construirIndice(corpus, falso, "m");
    const search = crearBuscador(corpus, indice, falso);
    expect(await search("beta", 10)).toHaveLength(3);
    expect(await search("beta", 0)).toEqual([]);
  });
  it("falla con un mensaje claro si el índice no contiene un documento", async () => {
    const indice = await construirIndice(corpus, falso, "m");
    indice.documentos.pop();
    await expect(crearBuscador(corpus, indice, falso)("alfa", 1)).rejects.toThrow("no contiene el documento c");
  });
});

describe("indiceVigente / cargarOConstruirIndice", () => {
  it("detecta cambios de modelo y de texto", async () => {
    const indice = await construirIndice(corpus, falso, "m");
    expect(indiceVigente(indice, corpus, "m")).toBe(true);
    expect(indiceVigente(indice, corpus, "otro")).toBe(false);
    expect(indiceVigente(indice, [doc("a", "alfa cambiado"), corpus[1]!, corpus[2]!], "m")).toBe(false);
  });
  it("calcula una vez, guarda indice.json y lo reutiliza después", async () => {
    const ruta = join(await mkdtemp(join(tmpdir(), "indice-")), "indice.json");
    const embed = vi.fn(falso);
    const primera = await cargarOConstruirIndice({ ruta, corpus, embed, modelo: "m" });
    const segunda = await cargarOConstruirIndice({ ruta, corpus, embed, modelo: "m" });
    expect(primera.reconstruido).toBe(true);
    expect(segunda.reconstruido).toBe(false);
    expect(embed).toHaveBeenCalledTimes(1);
    expect(JSON.parse(await readFile(ruta, "utf8")).modelo).toBe("m");
  });
  it("reconstruye si el archivo guardado es de otro modelo", async () => {
    const ruta = join(await mkdtemp(join(tmpdir(), "indice-")), "indice.json");
    await writeFile(ruta, JSON.stringify(await construirIndice(corpus, falso, "viejo")));
    const res = await cargarOConstruirIndice({ ruta, corpus, embed: falso, modelo: "nuevo" });
    expect(res.reconstruido).toBe(true);
    expect(res.indice.modelo).toBe("nuevo");
  });
});
