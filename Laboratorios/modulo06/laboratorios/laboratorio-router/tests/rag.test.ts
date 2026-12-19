import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Hit } from "../src/tipos.js";

const hit = (id: number): Hit => ({ id, titulo: `t${id}`, texto: `x${id}`, score: 0.5 });

const mocks = vi.hoisted(() => ({
  denseSearch: vi.fn(),
  hybridSearch: vi.fn(),
  judgeRewrite: vi.fn(),
  rewriteQuery: vi.fn(),
  expandQuery: vi.fn(),
  generarRespuesta: vi.fn(),
}));

vi.mock("../src/busqueda.js", async () => {
  const { rrf } = await import("../src/rrf.js");
  return {
    denseSearch: mocks.denseSearch,
    hybridSearch: mocks.hybridSearch,
    fusionar: async (listas: Hit[][]) => rrf(listas),
    resumenHits: (hits: Hit[]) => hits.map((h) => h.id),
  };
});
vi.mock("../src/llm.js", () => ({
  judgeRewrite: mocks.judgeRewrite,
  rewriteQuery: mocks.rewriteQuery,
  expandQuery: mocks.expandQuery,
  generarRespuesta: mocks.generarRespuesta,
}));
vi.mock("../src/db.js", () => ({
  getPool: () => ({ query: async () => ({ rows: [{ n: 26 }] }) }),
}));
// Sin trazas reales: ningún test debe escribir en Langfuse.
vi.mock("../src/traza.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/traza.js")>();
  return { ...real, abrirTraza: () => ({ raiz: real.Fase.nula(), id: null, cerrar: () => {} }) };
});

const { answerQuestion } = await import("../src/rag.js");

beforeEach(() => {
  vi.resetAllMocks();
  mocks.generarRespuesta.mockResolvedValue("respuesta");
});

describe("answerQuestion", () => {
  it("dense: una sola búsqueda y top-3 como contexto", async () => {
    mocks.denseSearch.mockResolvedValue([1, 2, 3, 4, 5].map(hit));
    const r = await answerQuestion("pregunta", "dense");
    expect(mocks.denseSearch).toHaveBeenCalledTimes(1);
    expect(r.hits.map((h) => h.id)).toEqual([1, 2, 3]);
    expect(mocks.judgeRewrite).not.toHaveBeenCalled();
  });

  it("rewrite: si el juez dice false no reescribe ni vuelve a buscar", async () => {
    mocks.denseSearch.mockResolvedValue([1, 2, 3].map(hit));
    mocks.judgeRewrite.mockResolvedValue({ rewrite: false, reason: "clara" });
    await answerQuestion("pregunta", "rewrite");
    expect(mocks.rewriteQuery).not.toHaveBeenCalled();
    expect(mocks.denseSearch).toHaveBeenCalledTimes(1);
  });

  it("rewrite: si el juez dice true busca de nuevo con la pregunta reescrita", async () => {
    mocks.denseSearch.mockResolvedValueOnce([1, 2, 3].map(hit)).mockResolvedValueOnce([7, 8, 9].map(hit));
    mocks.judgeRewrite.mockResolvedValue({ rewrite: true, reason: "vaga" });
    mocks.rewriteQuery.mockResolvedValue("consulta formal");
    const r = await answerQuestion("pregunta", "rewrite");
    expect(mocks.denseSearch).toHaveBeenLastCalledWith("consulta formal", expect.any(Number), expect.anything());
    expect(r.hits.map((h) => h.id)).toEqual([7, 8, 9]);
    expect(r.detalle.preguntaReescrita).toBe("consulta formal");
  });

  it("multiquery: busca con la original y cada variante y fusiona", async () => {
    mocks.expandQuery.mockResolvedValue(["v1", "v2", "v3"]);
    mocks.denseSearch.mockImplementation(async (q: string) => (q === "pregunta" ? [hit(1), hit(2)] : [hit(2), hit(3)]));
    const r = await answerQuestion("pregunta", "multiquery");
    expect(mocks.denseSearch).toHaveBeenCalledTimes(4);
    expect(r.hits[0].id).toBe(2);
  });

  it("hybrid: delega en hybridSearch", async () => {
    mocks.hybridSearch.mockResolvedValue([5, 6, 7].map(hit));
    const r = await answerQuestion("pregunta", "hybrid");
    expect(r.hits.map((h) => h.id)).toEqual([5, 6, 7]);
  });
});
