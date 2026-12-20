import { describe, expect, it } from "vitest";
import { ALLOWED_TABLES, MAX_COST } from "../../src/config.js";
import { checkPlan, collectRelations, type PlanNode } from "../../src/validate-plan.js";

describe("collectRelations: recorre el plan de forma recursiva", () => {
  it("un nodo sin tabla devuelve lista vacía", () => {
    expect(collectRelations({ "Node Type": "Result" })).toEqual([]);
  });

  it("una tabla en la raíz", () => {
    expect(collectRelations({ "Relation Name": "pedidos" })).toEqual(["pedidos"]);
  });

  it("tablas en nodos anidados a varios niveles", () => {
    const plan: PlanNode = {
      "Node Type": "Hash Join",
      Plans: [
        { "Relation Name": "pedidos" },
        { "Node Type": "Hash", Plans: [{ "Relation Name": "clientes" }, { Plans: [{ "Relation Name": "productos" }] }] },
      ],
    };
    expect(collectRelations(plan).sort()).toEqual(["clientes", "pedidos", "productos"]);
  });

  it("conserva las tablas repetidas (el filtrado de duplicados es cosa de quien lo usa)", () => {
    const plan: PlanNode = { Plans: [{ "Relation Name": "pedidos" }, { Plans: [{ "Relation Name": "pedidos" }] }] };
    expect(collectRelations(plan)).toEqual(["pedidos", "pedidos"]);
  });
});

describe("checkPlan: reglas sobre el plan", () => {
  it("acepta un plan con tablas permitidas y coste bajo", () => {
    expect(checkPlan({ "Total Cost": 30, Plans: [{ "Relation Name": "pedidos" }] })).toBeNull();
  });

  it("rechaza una tabla fuera de la lista blanca", () => {
    expect(checkPlan({ "Total Cost": 1, "Relation Name": "empleados" })).toMatch(/empleados/);
  });

  it("detecta la tabla prohibida aunque esté profundamente anidada y junto a otras permitidas", () => {
    const plan: PlanNode = {
      "Total Cost": 10,
      Plans: [{ "Relation Name": "pedidos" }, { Plans: [{ Plans: [{ "Relation Name": "empleados" }] }, { "Relation Name": "pedidos" }] }],
    };
    expect(checkPlan(plan)).toMatch(/no permitidas: empleados/);
  });

  it("lista todas las tablas prohibidas sin repetirlas", () => {
    const plan: PlanNode = {
      "Total Cost": 1,
      Plans: [{ "Relation Name": "empleados" }, { "Relation Name": "empleados" }, { "Relation Name": "secretos" }],
    };
    expect(checkPlan(plan)).toBe("La consulta usa tablas no permitidas: empleados, secretos");
  });

  it("acepta cada una de las tablas permitidas", () => {
    for (const table of ALLOWED_TABLES) {
      expect(checkPlan({ "Total Cost": 1, "Relation Name": table })).toBeNull();
    }
  });

  it("el coste justo en el límite se acepta", () => {
    expect(checkPlan({ "Total Cost": MAX_COST, "Relation Name": "pedidos" })).toBeNull();
  });

  it("un coste por encima del límite se rechaza", () => {
    expect(checkPlan({ "Total Cost": MAX_COST + 0.01, "Relation Name": "pedidos" })).toMatch(/Coste estimado demasiado alto/);
  });

  it("el CROSS JOIN del enunciado (coste ≈ 212.000) queda rechazado", () => {
    expect(checkPlan({ "Total Cost": 212776.88, "Relation Name": "pedidos" })).toMatch(/212776.88/);
  });

  it("si el plan no trae coste no rechaza por coste", () => {
    expect(checkPlan({ "Relation Name": "pedidos" })).toBeNull();
  });

  it("la tabla prohibida se avisa antes que el coste", () => {
    expect(checkPlan({ "Total Cost": 999999, "Relation Name": "empleados" })).toMatch(/tablas no permitidas/);
  });
});
