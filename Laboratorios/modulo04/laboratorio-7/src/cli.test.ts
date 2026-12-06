import { describe, expect, it } from "vitest";
import { parsearArgumentos } from "./cli.js";

describe("parsearArgumentos", () => {
  it("une las palabras de la consulta", () => {
    expect(parsearArgumentos(["dormir", "bien"])).toEqual({ consulta: "dormir bien" });
  });

  it("lee --categoria en cualquier posición", () => {
    expect(parsearArgumentos(["--categoria", "salud", "dormir"])).toEqual({ consulta: "dormir", categoria: "salud" });
    expect(parsearArgumentos(["dormir", "--categoria", "salud"])).toEqual({ consulta: "dormir", categoria: "salud" });
  });

  it("falla sin consulta o sin valor de categoría", () => {
    expect(() => parsearArgumentos([])).toThrow(/Uso/);
    expect(() => parsearArgumentos(["x", "--categoria"])).toThrow(/--categoria/);
  });
});
