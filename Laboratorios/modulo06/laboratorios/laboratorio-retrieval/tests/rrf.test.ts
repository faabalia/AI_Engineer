import { describe, expect, it } from "vitest";
import { rrf } from "../src/rrf.js";
import type { Hit } from "../src/tipos.js";

const hit = (id: number): Hit => ({ id, titulo: `t${id}`, texto: `x${id}`, score: 0 });

describe("rrf", () => {
  it("suma 1/(60+posición) con posiciones desde 1", () => {
    const [primero] = rrf([[hit(1)], [hit(2), hit(1)]]);
    expect(primero.id).toBe(1);
    expect(primero.score).toBeCloseTo(1 / 61 + 1 / 62, 10);
  });

  it("no duplica documentos y ordena por score descendente", () => {
    const fusion = rrf([[hit(1), hit(2), hit(3)], [hit(3), hit(2), hit(4)]]);
    expect(fusion.map((h) => h.id)).toEqual([3, 2, 1, 4]);
    expect(new Set(fusion.map((h) => h.id)).size).toBe(fusion.length);
    for (let i = 1; i < fusion.length; i++) expect(fusion[i - 1].score).toBeGreaterThanOrEqual(fusion[i].score);
  });

  it("respeta la constante k", () => {
    expect(rrf([[hit(1)]], 10)[0].score).toBeCloseTo(1 / 11, 10);
  });

  it("devuelve una lista vacía sin listas", () => {
    expect(rrf([])).toEqual([]);
  });
});
