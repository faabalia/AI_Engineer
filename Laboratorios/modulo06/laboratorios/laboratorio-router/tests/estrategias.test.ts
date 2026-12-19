import { describe, expect, it } from "vitest";
import { esRuta, RUTA_MAS_CARA, RUTA_RESERVA, RUTAS, STRATEGIES } from "../src/estrategias.js";

describe("STRATEGIES", () => {
  it("define las seis rutas", () => {
    expect(Object.keys(STRATEGIES).sort()).toEqual([...RUTAS].sort());
  });

  it("las rutas sin búsqueda no activan nada relacionado con buscar", () => {
    for (const ruta of RUTAS) {
      const e = STRATEGIES[ruta];
      if (e.search) continue;
      expect(e.rewrite || e.hybrid || e.rerank, ruta).toBe(false);
      expect(e.candidatos, ruta).toBe(0);
      expect(e.respuesta, ruta).not.toBe("documentos");
    }
  });

  it("las rutas con búsqueda responden con documentos y traen al menos topN candidatos", () => {
    for (const ruta of RUTAS) {
      const e = STRATEGIES[ruta];
      if (!e.search) continue;
      expect(e.respuesta, ruta).toBe("documentos");
      expect(e.candidatos, ruta).toBeGreaterThanOrEqual(e.topN);
    }
  });

  it("el re-ranking solo tiene sentido si hay más candidatos que topN", () => {
    for (const ruta of RUTAS) {
      const e = STRATEGIES[ruta];
      if (e.rerank) expect(e.candidatos, ruta).toBeGreaterThan(e.topN);
    }
  });

  it("la ruta de reserva y la más cara existen y buscan", () => {
    expect(STRATEGIES[RUTA_RESERVA].search).toBe(true);
    expect(STRATEGIES[RUTA_MAS_CARA].rerank).toBe(true);
  });

  it("esRuta distingue rutas válidas de basura", () => {
    expect(esRuta("vague")).toBe(true);
    expect(esRuta("inventada")).toBe(false);
    expect(esRuta(undefined)).toBe(false);
  });
});
