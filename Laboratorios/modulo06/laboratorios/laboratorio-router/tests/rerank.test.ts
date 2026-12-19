import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Hit } from "../src/tipos.js";

const hit = (id: number): Hit => ({ id, titulo: `t${id}`, texto: `x${id}`, score: 0.5 });
const candidatos = [10, 20, 30, 40, 50].map(hit);

const mocks = vi.hoisted(() => ({ completar: vi.fn() }));
vi.mock("../src/openai.js", () => ({ completar: mocks.completar }));

const { ordenarPorPuntuacion, parsearPuntuaciones, rerank } = await import("../src/rerank.js");
const { Fase } = await import("../src/traza.js");

beforeEach(() => vi.resetAllMocks());

describe("ordenarPorPuntuacion", () => {
  it("sube un candidato del final al principio (lo que el top-3 por búsqueda no podía)", () => {
    const r = ordenarPorPuntuacion(candidatos, [{ indice: 5, puntuacion: 9 }, { indice: 1, puntuacion: 4 }], 3);
    expect(r.map((h) => h.id)).toEqual([50, 10, 20]);
    expect(r[0].score).toBe(9);
  });

  it("un candidato sin puntuar vale 0 y los empates conservan el orden original", () => {
    const r = ordenarPorPuntuacion(candidatos, [{ indice: 3, puntuacion: 7 }], 5);
    expect(r.map((h) => h.id)).toEqual([30, 10, 20, 40, 50]);
  });

  it("ignora índices inventados y repetidos, y recorta puntuaciones fuera de 0..10", () => {
    const r = ordenarPorPuntuacion(
      candidatos,
      [
        { indice: 99, puntuacion: 10 },
        { indice: 0, puntuacion: 10 },
        { indice: 2, puntuacion: 50 },
        { indice: 2, puntuacion: 1 },
        { indice: 4, puntuacion: -3 },
      ],
      2,
    );
    expect(r.map((h) => [h.id, h.score])).toEqual([[20, 10], [10, 0]]);
  });

  it("no modifica los candidatos originales", () => {
    ordenarPorPuntuacion(candidatos, [{ indice: 5, puntuacion: 9 }], 3);
    expect(candidatos[4].score).toBe(0.5);
  });
});

describe("parsearPuntuaciones", () => {
  it("lee un formato válido y rechaza el resto", () => {
    expect(parsearPuntuaciones('{"puntuaciones":[{"indice":1,"puntuacion":8}]}')).toEqual([{ indice: 1, puntuacion: 8 }]);
    expect(parsearPuntuaciones("basura")).toBeNull();
    expect(parsearPuntuaciones('{"otra":1}')).toBeNull();
    expect(parsearPuntuaciones('{"puntuaciones":[{"indice":"1","puntuacion":8}]}')).toBeNull();
  });
});

describe("rerank", () => {
  it("hace una sola llamada con todos los candidatos numerados y devuelve el topN reordenado", async () => {
    mocks.completar.mockResolvedValue(
      JSON.stringify({ puntuaciones: [1, 2, 3, 4, 5].map((i) => ({ indice: i, puntuacion: i })) }),
    );
    const r = await rerank("pregunta", candidatos, 3);
    expect(mocks.completar).toHaveBeenCalledTimes(1);
    const mensajeUsuario = mocks.completar.mock.calls[0][1][1].content as string;
    expect(mensajeUsuario).toContain("[1] t10");
    expect(mensajeUsuario).toContain("[5] t50");
    expect(r.map((h) => h.id)).toEqual([50, 40, 30]);
  });

  it("si el juez devuelve algo ilegible, conserva el orden de la búsqueda y lo registra", async () => {
    mocks.completar.mockResolvedValue("no sé");
    const fase = Fase.nula();
    const espia = vi.spyOn(fase, "fase");
    const r = await rerank("pregunta", candidatos, 3, fase);
    expect(r.map((h) => h.id)).toEqual([10, 20, 30]);
    expect(mocks.completar).toHaveBeenCalledTimes(1);
    // "reranking" es la fase que abre rerank; el fallback cuelga de esa fase hija.
    expect(espia.mock.calls.map((c) => c[0])).toContain("reranking");
  });

  it("sin candidatos no llama al modelo", async () => {
    expect(await rerank("pregunta", [], 3)).toEqual([]);
    expect(mocks.completar).not.toHaveBeenCalled();
  });
});
