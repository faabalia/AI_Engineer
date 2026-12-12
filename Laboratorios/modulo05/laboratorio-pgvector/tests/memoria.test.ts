import { beforeEach, describe, expect, it, vi } from "vitest";
import { corpus } from "../src/corpus.js";
import { createMemorySearch } from "../src/memoria.js";
import { embeber } from "../src/openai.js"; // ya simulado por tests/setup.ts

describe("createMemorySearch", () => {
  beforeEach(() => {
    vi.mocked(embeber).mockClear();
  });

  it("calcula los embeddings del corpus UNA vez, al crearse", async () => {
    const search = await createMemorySearch();
    expect(embeber).toHaveBeenCalledTimes(1);
    expect(vi.mocked(embeber).mock.calls[0][0]).toHaveLength(corpus.length);

    await search("¿cómo me doy de baja?", 3);
    await search("¿a qué hora abrís?", 3);
    // Cada búsqueda solo embebe la pregunta: 1 llamada por búsqueda, no 1 por documento.
    expect(embeber).toHaveBeenCalledTimes(3);
  });

  it("devuelve los documentos más parecidos primero", async () => {
    const search = await createMemorySearch();
    const resultados = await search("quiero la baja, cancelación", 2);
    // Con los vectores falsos, solo las dos políticas de bajas mencionan baja/cancelación.
    expect(resultados.map((r) => r.id).sort()).toEqual([1, 2]);
  });

  it("ordena de mayor a menor similitud", async () => {
    const search = await createMemorySearch();
    const resultados = await search("horario de apertura", corpus.length);
    for (let i = 1; i < resultados.length; i++) {
      expect(resultados[i - 1].similitud).toBeGreaterThanOrEqual(resultados[i].similitud);
    }
    // Con los vectores falsos, solo dos documentos hablan de horarios: el 4
    // (horarios) y el 8 (normas, que menciona "horario de apertura"). Uno de
    // los dos tiene que ir primero.
    expect([4, 8]).toContain(resultados[0].id);
  });

  it("respeta k", async () => {
    const search = await createMemorySearch();
    expect(await search("baja", 1)).toHaveLength(1);
    expect(await search("baja", 4)).toHaveLength(4);
  });

  it("si k es mayor que el corpus, devuelve todo el corpus", async () => {
    const search = await createMemorySearch();
    expect(await search("baja", 999)).toHaveLength(corpus.length);
  });

  it("cada resultado cumple el contrato (y no menciona el almacén)", async () => {
    const search = await createMemorySearch();
    const [r] = await search("baja", 1);
    expect(Object.keys(r).sort()).toEqual(
      ["fecha", "fuente", "id", "similitud", "texto", "titulo"].sort(),
    );
    expect(typeof r.id).toBe("number");
    expect(r.similitud).toBeGreaterThanOrEqual(-1);
    expect(r.similitud).toBeLessThanOrEqual(1);
  });

  it("devuelve los datos tal como están en el corpus", async () => {
    const search = await createMemorySearch();
    const [r] = await search("horario de apertura", 1);
    const original = corpus.find((d) => d.id === r.id)!;
    expect(r).toMatchObject({
      titulo: original.titulo,
      fuente: original.fuente,
      fecha: original.fecha,
      texto: original.texto,
    });
  });
});
