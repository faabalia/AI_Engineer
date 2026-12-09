import { describe, expect, it } from "vitest";
import { cosenoEntre, latenciaMediaMs, media, recall, similitudMediaEntrePares } from "./metricas.js";

describe("cosenoEntre", () => {
  it("vale 1 para vectores paralelos, 0 para ortogonales y -1 para opuestos", () => {
    expect(cosenoEntre([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosenoEntre([1, 0], [0, 3])).toBeCloseTo(0);
    expect(cosenoEntre([1, 1], [-1, -1])).toBeCloseTo(-1);
  });
});

describe("recall", () => {
  it("cuenta la proporción de ids exactos recuperados", () => {
    expect(recall([1, 2, 3, 4, 5], [5, 4, 3, 9, 8])).toBeCloseTo(0.6);
    expect(recall([1, 2], [2, 1])).toBe(1);
    expect(recall([1, 2], [])).toBe(0);
  });
});

describe("similitudMediaEntrePares", () => {
  it("es 1 si todos son iguales y baja si son distintos", () => {
    expect(similitudMediaEntrePares([[1, 0], [1, 0], [1, 0]])).toBeCloseTo(1);
    expect(similitudMediaEntrePares([[1, 0], [0, 1]])).toBeCloseTo(0);
  });
});

describe("media y latencia", () => {
  it("calcula la media", () => {
    expect(media([1, 2, 3])).toBe(2);
  });

  it("mide una latencia positiva", async () => {
    expect(await latenciaMediaMs(async () => {}, 3)).toBeGreaterThanOrEqual(0);
  });
});
