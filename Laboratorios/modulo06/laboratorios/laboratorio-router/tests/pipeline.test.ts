import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Ruta } from "../src/estrategias.js";
import type { Hit } from "../src/tipos.js";

const hit = (id: number): Hit => ({ id, titulo: `t${id}`, texto: `x${id}`, score: 0.5 });
const hits = (n: number) => Array.from({ length: n }, (_, i) => hit(i + 1));

const mocks = vi.hoisted(() => ({
  classifyQuery: vi.fn(),
  denseSearch: vi.fn(),
  hybridSearch: vi.fn(),
  rerank: vi.fn(),
  rewriteQuery: vi.fn(),
  generarRespuesta: vi.fn(),
  completar: vi.fn(),
  query: vi.fn(),
}));

vi.mock("../src/router.js", () => ({ classifyQuery: mocks.classifyQuery }));
vi.mock("../src/busqueda.js", () => ({
  denseSearch: mocks.denseSearch,
  hybridSearch: mocks.hybridSearch,
  resumenHits: (h: Hit[]) => h.map((x) => x.id),
}));
vi.mock("../src/rerank.js", () => ({ rerank: mocks.rerank }));
vi.mock("../src/llm.js", () => ({ rewriteQuery: mocks.rewriteQuery, generarRespuesta: mocks.generarRespuesta }));
vi.mock("../src/openai.js", () => ({ completar: mocks.completar }));
vi.mock("../src/db.js", () => ({ getPool: () => ({ query: mocks.query }) }));
// Sin trazas reales: ningún test debe escribir en Langfuse.
vi.mock("../src/traza.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/traza.js")>();
  return { ...real, abrirTraza: () => ({ raiz: real.Fase.nula(), id: null, cerrar: () => {} }) };
});

const { answerQuestion } = await import("../src/pipeline.js");
const { MENSAJE_RECHAZO } = await import("../src/respuestas.js");

// El clasificador simulado gasta 100 tokens, como uno real.
function clasifica(strategy: Ruta, fallback = false) {
  mocks.classifyQuery.mockImplementation(async (_p: string, f: { usar: (u: { input: number; output: number }) => void }) => {
    f.usar({ input: 90, output: 10 });
    return { strategy, reason: "porque sí", fallback };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.query.mockResolvedValue({ rows: [{ n: 26 }] });
  mocks.generarRespuesta.mockResolvedValue("respuesta con documentos");
  mocks.completar.mockResolvedValue("respuesta directa");
  mocks.denseSearch.mockImplementation(async (_q: string, k: number) => hits(k));
  mocks.hybridSearch.mockImplementation(async (_q: string, k: number) => hits(k));
});

describe("rutas sin búsqueda: la traza demuestra que no se toca la base de datos", () => {
  for (const ruta of ["conversational", "out_of_domain"] as const) {
    it(`${ruta}: ni base de datos, ni búsquedas, ni generación con contexto`, async () => {
      clasifica(ruta);
      const r = await answerQuestion("hola");
      expect(r.ruta).toBe(ruta);
      expect(r.buscado).toBe(false);
      expect(r.ids).toEqual([]);
      expect(mocks.query).not.toHaveBeenCalled();
      expect(mocks.denseSearch).not.toHaveBeenCalled();
      expect(mocks.hybridSearch).not.toHaveBeenCalled();
      expect(mocks.rerank).not.toHaveBeenCalled();
      expect(mocks.rewriteQuery).not.toHaveBeenCalled();
      expect(mocks.generarRespuesta).not.toHaveBeenCalled();
    });
  }

  it("conversational responde con el modelo, sin contexto", async () => {
    clasifica("conversational");
    const r = await answerQuestion("hola");
    expect(r.respuesta).toBe("respuesta directa");
    expect(mocks.completar).toHaveBeenCalledTimes(1);
  });

  it("out_of_domain rechaza con un texto fijo y sin llamar al modelo", async () => {
    clasifica("out_of_domain");
    const r = await answerQuestion("receta de paella");
    expect(r.respuesta).toBe(MENSAJE_RECHAZO);
    expect(mocks.completar).not.toHaveBeenCalled();
    expect(r.tokens.generacion).toBe(0);
  });
});

describe("rutas con búsqueda: cada una lee su receta", () => {
  it("factual: densa, 3 candidatos, sin reescritura ni re-ranking", async () => {
    clasifica("factual");
    const r = await answerQuestion("p");
    expect(mocks.denseSearch).toHaveBeenCalledWith("p", 3, expect.anything());
    expect(mocks.hybridSearch).not.toHaveBeenCalled();
    expect(mocks.rewriteQuery).not.toHaveBeenCalled();
    expect(mocks.rerank).not.toHaveBeenCalled();
    expect(r.ids).toEqual([1, 2, 3]);
    expect(r.buscado).toBe(true);
  });

  it("lookup: híbrida, 3 candidatos", async () => {
    clasifica("lookup");
    await answerQuestion("BK-225");
    expect(mocks.hybridSearch).toHaveBeenCalledWith("BK-225", 3, expect.anything());
    expect(mocks.denseSearch).not.toHaveBeenCalled();
  });

  it("comparative: densa con 20 candidatos, re-ranking y el top-3 re-ordenado llega a la generación", async () => {
    clasifica("comparative");
    mocks.rerank.mockImplementation(async (_p: string, c: Hit[], n: number) => [c[17], c[4], c[0]].slice(0, n));
    const r = await answerQuestion("A o B");
    expect(mocks.denseSearch).toHaveBeenCalledWith("A o B", 20, expect.anything());
    expect(mocks.rerank).toHaveBeenCalledTimes(1);
    const [, candidatos, topN] = mocks.rerank.mock.calls[0];
    expect(candidatos).toHaveLength(20);
    expect(topN).toBe(3);
    expect(r.ids).toEqual([18, 5, 1]);
    expect(mocks.generarRespuesta.mock.calls[0][1].map((h: Hit) => h.id)).toEqual([18, 5, 1]);
  });

  it("vague: reescribe y busca con la pregunta reescrita, pero genera con la original", async () => {
    clasifica("vague");
    mocks.rewriteQuery.mockResolvedValue("consulta formal");
    await answerQuestion("lo del reembolso");
    expect(mocks.rewriteQuery).toHaveBeenCalledWith("lo del reembolso", expect.anything());
    expect(mocks.denseSearch).toHaveBeenCalledWith("consulta formal", 3, expect.anything());
    expect(mocks.generarRespuesta.mock.calls[0][0]).toBe("lo del reembolso");
  });

  it("sin documentos indexados lanza un error claro", async () => {
    clasifica("factual");
    mocks.query.mockResolvedValue({ rows: [{ n: 0 }] });
    await expect(answerQuestion("p")).rejects.toThrow(/indexar/);
  });
});

describe("forzarRuta (el experimento «sin router»)", () => {
  it("no llama al clasificador, ejecuta la ruta pedida y no cobra tokens de clasificación", async () => {
    mocks.rerank.mockImplementation(async (_p: string, c: Hit[], n: number) => c.slice(0, n));
    const r = await answerQuestion("hola", { forzarRuta: "comparative" });
    expect(mocks.classifyQuery).not.toHaveBeenCalled();
    expect(r.ruta).toBe("comparative");
    expect(r.fallback).toBe(false);
    expect(mocks.rerank).toHaveBeenCalledTimes(1);
    expect(r.tokens.clasificador).toBe(0);
  });
});

describe("resultado", () => {
  it("devuelve ruta, razón y la marca de fallback del clasificador", async () => {
    clasifica("factual", true);
    const r = await answerQuestion("p");
    expect(r).toMatchObject({ ruta: "factual", razon: "porque sí", fallback: true });
  });

  it("separa los tokens del clasificador de los demás y el total los suma", async () => {
    clasifica("factual");
    mocks.generarRespuesta.mockImplementation(async (_p: string, _h: Hit[], f: { usar: (u: { input: number; output: number }) => void }) => {
      f.usar({ input: 300, output: 50 });
      return "respuesta";
    });
    const r = await answerQuestion("p");
    expect(r.tokens).toMatchObject({ clasificador: 100, reescritura: 0, reranking: 0, generacion: 350, total: 450 });
  });

  it("el re-ranking cuenta aparte", async () => {
    clasifica("comparative");
    mocks.rerank.mockImplementation(async (_p: string, c: Hit[], n: number, f: { usar: (u: { input: number; output: number }) => void }) => {
      f.usar({ input: 3000, output: 200 });
      return c.slice(0, n);
    });
    const r = await answerQuestion("p");
    expect(r.tokens.reranking).toBe(3200);
    expect(r.tokens.total).toBe(3300);
  });
});
