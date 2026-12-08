import { describe, expect, it } from "vitest";
import { similitudCoseno } from "./similitud.js";

describe("similitudCoseno", () => {
  it("vale 1 para vectores en la misma dirección aunque tengan distinta longitud", () => {
    expect(similitudCoseno([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
  });
  it("vale 0 para vectores ortogonales", () => {
    expect(similitudCoseno([1, 0], [0, 1])).toBe(0);
  });
  it("vale -1 para vectores opuestos", () => {
    expect(similitudCoseno([1, 1], [-1, -1])).toBeCloseTo(-1);
  });
  it("devuelve 0 si algún vector es nulo", () => {
    expect(similitudCoseno([0, 0], [1, 1])).toBe(0);
  });
  it("falla si las dimensiones no coinciden", () => {
    expect(() => similitudCoseno([1], [1, 2])).toThrow("distinta dimensión");
  });
});
