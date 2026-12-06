import { describe, expect, it } from "vitest";
import { formatearResultados } from "./formato.js";

describe("formatearResultados", () => {
  it("muestra posición, score con 4 decimales, título y categoría", () => {
    const out = formatearResultados("dormir", [{ titulo: "Sueño", categoria: "salud", texto: "abc", score: 0.81234 }]);
    expect(out).toContain('Consulta: "dormir"');
    expect(out).toContain("1. 0.8123  Sueño (salud)");
  });

  it("indica el filtro y recorta textos largos", () => {
    const out = formatearResultados("x", [{ titulo: "T", categoria: "c", texto: "a".repeat(200), score: 1 }], "c");
    expect(out).toContain("[categoría: c]");
    expect(out).toContain(`${"a".repeat(90)}…`);
  });

  it("avisa cuando no hay resultados", () => {
    expect(formatearResultados("x", [])).toContain("(sin resultados)");
  });
});
