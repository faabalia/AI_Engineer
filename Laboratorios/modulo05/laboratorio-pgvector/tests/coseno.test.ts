import { describe, expect, it } from "vitest";
import { coseno } from "../src/memoria.js";

describe("coseno", () => {
  it("vale 1 para vectores con la misma dirección", () => {
    expect(coseno([1, 0], [1, 0])).toBeCloseTo(1);
    expect(coseno([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
  });

  it("vale 0 para vectores perpendiculares (sin relación)", () => {
    expect(coseno([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it("vale -1 para vectores con direcciones opuestas", () => {
    expect(coseno([1, 0], [-1, 0])).toBeCloseTo(-1);
  });

  it("ignora la longitud: solo importa la dirección", () => {
    expect(coseno([1, 0], [5, 0])).toBeCloseTo(1);
    expect(coseno([1, 1], [100, 100])).toBeCloseTo(1);
  });

  it("es simétrico", () => {
    const a = [0.2, -0.5, 0.9];
    const b = [0.7, 0.1, -0.3];
    expect(coseno(a, b)).toBeCloseTo(coseno(b, a));
  });

  it("calcula un valor intermedio conocido (45 grados = √2/2)", () => {
    expect(coseno([1, 0], [1, 1])).toBeCloseTo(Math.SQRT1_2);
  });

  it("coincide con producto escalar / (norma × norma) hecho a mano", () => {
    // a·b = 1*4 + 2*5 + 3*6 = 32; |a| = √14; |b| = √77
    expect(coseno([1, 2, 3], [4, 5, 6])).toBeCloseTo(32 / (Math.sqrt(14) * Math.sqrt(77)));
  });
});
