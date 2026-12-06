import { Document } from "@langchain/core/documents";
import type { VectorStore } from "@langchain/core/vectorstores";
import { describe, expect, it } from "vitest";
import { Buscador } from "./buscador.js";

/** VectorStore falso: registra con qué argumentos se le llama y devuelve lo que le demos. */
function almacenFalso(respuesta: [Document, number][] = []) {
  const llamadas: { consulta: string; k: number; filtro: unknown }[] = [];
  const almacen = {
    async similaritySearchWithScore(consulta: string, k: number, filtro?: unknown) {
      llamadas.push({ consulta, k, filtro });
      return respuesta;
    },
  } as unknown as VectorStore;
  return { almacen, llamadas };
}

const doc = new Document({ pageContent: "texto docker", metadata: { titulo: "Qué es Docker", categoria: "tecnologia", archivo: "01.txt" } });
const categorias = ["tecnologia", "salud"];

describe("Buscador", () => {
  it("pide 3 resultados por defecto y sin filtro", async () => {
    const { almacen, llamadas } = almacenFalso();
    await new Buscador(almacen, categorias).buscar("contenedores");
    expect(llamadas).toEqual([{ consulta: "contenedores", k: 3, filtro: undefined }]);
  });

  it("traduce la categoría a un filtro de Qdrant sobre metadata.categoria", async () => {
    const { almacen, llamadas } = almacenFalso();
    await new Buscador(almacen, categorias).buscar("dormir", { categoria: "salud" });
    expect(llamadas[0]?.filtro).toEqual({ must: [{ key: "metadata.categoria", match: { value: "salud" } }] });
  });

  it("permite cambiar k", async () => {
    const { almacen, llamadas } = almacenFalso();
    await new Buscador(almacen, categorias).buscar("x", { k: 5 });
    expect(llamadas[0]?.k).toBe(5);
  });

  it("devuelve título, categoría, texto original y score", async () => {
    const { almacen } = almacenFalso([[doc, 0.83]]);
    const r = await new Buscador(almacen, categorias).buscar("docker");
    expect(r).toEqual([{ titulo: "Qué es Docker", categoria: "tecnologia", texto: "texto docker", score: 0.83 }]);
  });

  it("rechaza una categoría desconocida sin llamar al almacén", async () => {
    const { almacen, llamadas } = almacenFalso();
    await expect(new Buscador(almacen, categorias).buscar("x", { categoria: "magia" })).rejects.toThrow(/Categoría desconocida "magia"/);
    expect(llamadas).toHaveLength(0);
  });

  it("rechaza una consulta vacía", async () => {
    const { almacen, llamadas } = almacenFalso();
    await expect(new Buscador(almacen, categorias).buscar("   ")).rejects.toThrow(/vacía/);
    expect(llamadas).toHaveLength(0);
  });
});
