import { describe, expect, it } from "vitest";
import type { Ruta } from "../src/estrategias.js";
import { acierto, ahorro, costePorRuta, matrizConfusion, porcentaje, totales, type Fila } from "../src/metricas.js";

const fila = (esperada: Ruta, elegida: Ruta | null, tokens = 100, extra: Partial<Fila> = {}): Fila => ({
  id: 1,
  pregunta: "p",
  esperada,
  elegida,
  razon: "",
  fallback: false,
  tokens,
  tokensRerank: 0,
  latenciaMs: 1000,
  ...extra,
});

describe("acierto", () => {
  it("cuenta las filas con la ruta esperada y trata el error como fallo", () => {
    const filas = [fila("factual", "factual"), fila("lookup", "comparative"), fila("vague", null, 0, { error: "x" }), fila("vague", "vague")];
    expect(acierto(filas)).toEqual({ aciertos: 2, total: 4, porcentaje: 50 });
  });

  it("porcentaje con total 0 no divide por cero", () => {
    expect(porcentaje(0, 0)).toBe(0);
  });
});

describe("matrizConfusion", () => {
  it("cuenta esperada contra elegida, con columna aparte para errores", () => {
    const m = matrizConfusion([fila("lookup", "lookup"), fila("lookup", "comparative"), fila("lookup", "comparative"), fila("vague", null, 0)]);
    expect(m.lookup.lookup).toBe(1);
    expect(m.lookup.comparative).toBe(2);
    expect(m.vague.error).toBe(1);
    expect(m.factual.factual).toBe(0);
  });
});

describe("costePorRuta", () => {
  it("agrupa por la ruta ejecutada, promedia y separa el re-ranking", () => {
    const filas = [
      fila("comparative", "comparative", 4000, { tokensRerank: 3000, latenciaMs: 6000 }),
      fila("lookup", "comparative", 5000, { tokensRerank: 3400, latenciaMs: 8000 }),
      fila("factual", "factual", 1400, { latenciaMs: 2000 }),
    ];
    const c = Object.fromEntries(costePorRuta(filas).map((x) => [x.ruta, x]));
    expect(c.comparative).toMatchObject({ n: 2, tokensMedios: 4500, tokensRerankMedios: 3200, latenciaMediaMs: 7000 });
    expect(c.factual).toMatchObject({ n: 1, tokensMedios: 1400, tokensRerankMedios: 0 });
    expect(c.vague.n).toBe(0);
  });

  it("ignora las filas con error", () => {
    const c = costePorRuta([fila("factual", "factual", 0, { error: "x" })]).find((x) => x.ruta === "factual")!;
    expect(c.n).toBe(0);
  });
});

describe("totales y ahorro", () => {
  it("suma tokens, re-ranking y latencia de las filas sin error", () => {
    const t = totales([fila("factual", "factual", 100, { tokensRerank: 10 }), fila("vague", "vague", 50), fila("vague", null, 0, { error: "x" })]);
    expect(t).toEqual({ tokens: 150, tokensRerank: 10, latenciaMs: 2000 });
  });

  it("ahorro positivo si cuesta menos, negativo si cuesta más", () => {
    expect(ahorro(40, 100)).toBe(60);
    expect(ahorro(120, 100)).toBe(-20);
    expect(ahorro(5, 0)).toBe(0);
  });
});
