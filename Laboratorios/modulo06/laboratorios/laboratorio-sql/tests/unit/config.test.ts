import { describe, expect, it } from "vitest";
import { ALLOWED_TABLES, MAX_COST, MAX_REPAIRS, MAX_ROWS, STATEMENT_TIMEOUT, requireEnv } from "../../src/config.js";

// Valores que el enunciado fija o que se calibraron: si alguien los cambia por error, estos tests avisan.
describe("configuración", () => {
  it("la lista blanca tiene exactamente las 4 tablas del enunciado", () => {
    expect([...ALLOWED_TABLES].sort()).toEqual(["clientes", "pedidos", "pedidos_items", "productos"]);
  });

  it("empleados NO está en la lista blanca", () => {
    expect(ALLOWED_TABLES).not.toContain("empleados");
  });

  it("límites del enunciado", () => {
    expect(MAX_ROWS).toBe(500);
    expect(MAX_REPAIRS).toBe(2);
    expect(STATEMENT_TIMEOUT).toBe("3s");
  });

  it("MAX_COST deja margen sobre las consultas legítimas (≈38) y queda muy por debajo del CROSS JOIN (≈212.000)", () => {
    expect(MAX_COST).toBeGreaterThan(38 * 5);
    expect(MAX_COST).toBeLessThan(212000 / 10);
  });
});

describe("requireEnv", () => {
  it("devuelve el valor si existe", () => {
    process.env.PRUEBA_LAB_SQL = "valor";
    expect(requireEnv("PRUEBA_LAB_SQL")).toBe("valor");
    delete process.env.PRUEBA_LAB_SQL;
  });

  it("lanza un error claro con el nombre de la variable si falta", () => {
    expect(() => requireEnv("VARIABLE_QUE_NO_EXISTE")).toThrow(/VARIABLE_QUE_NO_EXISTE/);
  });
});
