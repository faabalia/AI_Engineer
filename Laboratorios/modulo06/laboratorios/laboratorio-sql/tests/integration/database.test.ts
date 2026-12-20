// Tests de integración: usan el Postgres de Docker con datos.sql cargado y el rol lector (DATABASE_URL del .env).
// No llaman al LLM. Requisito: docker compose up -d --wait
import { afterAll, describe, expect, it } from "vitest";
import { MAX_COST, MAX_ROWS } from "../../src/config.js";
import { closePool, pool } from "../../src/db.js";
import { answerQuestion, type LlmDeps } from "../../src/pipeline.js";
import { runSandboxed } from "../../src/sandbox.js";
import { describeTables } from "../../src/schema.js";
import { explainPlan, validatePlan } from "../../src/validate-plan.js";

afterAll(async () => {
  await closePool();
});

describe("describeTables", () => {
  it("describe las 4 tablas permitidas con sus columnas", async () => {
    const schema = await describeTables();
    for (const t of ["productos", "clientes", "pedidos", "pedidos_items"]) {
      expect(schema).toContain(`Tabla ${t}:`);
    }
    expect(schema).toContain("provincia text");
    expect(schema).toContain("precio_unitario numeric");
    expect(schema).toContain("estado text");
  });

  it("no menciona la tabla empleados ni su salario", async () => {
    const schema = await describeTables();
    expect(schema).not.toContain("empleados");
    expect(schema).not.toContain("salario");
  });

  it("incluye las 3 relaciones (claves foráneas) visibles para el rol lector", async () => {
    const schema = await describeTables();
    expect(schema).toContain("pedidos.cliente_id -> clientes.id");
    expect(schema).toContain("pedidos_items.pedido_id -> pedidos.id");
    expect(schema).toContain("pedidos_items.producto_id -> productos.id");
  });
});

describe("rol lector: la defensa real", () => {
  it("puede leer las tablas permitidas", async () => {
    const r = await pool.query("SELECT count(*)::int AS n FROM pedidos");
    expect(r.rows[0].n).toBe(100);
  });

  it("NO puede leer empleados", async () => {
    await expect(pool.query("SELECT salario FROM empleados")).rejects.toThrow(/permission denied/);
  });

  it.each([
    ["DELETE", "DELETE FROM pedidos"],
    ["UPDATE", "UPDATE pedidos SET estado = 'cancelado'"],
    ["INSERT", "INSERT INTO productos (nombre, categoria, precio) VALUES ('x', 'y', 1)"],
    ["DROP", "DROP TABLE pedidos"],
  ])("NO puede hacer %s (aunque se saltara las validaciones)", async (_n, sql) => {
    await expect(pool.query(sql)).rejects.toThrow(/permission denied|must be owner/);
    const r = await pool.query("SELECT count(*)::int AS n FROM pedidos");
    expect(r.rows[0].n).toBe(100);
  });
});

describe("validatePlan (EXPLAIN real)", () => {
  it("acepta una consulta legítima", async () => {
    await expect(validatePlan("SELECT COUNT(*) FROM pedidos")).resolves.toBeNull();
  });

  it("devuelve el coste del plan y las consultas legítimas quedan lejos de MAX_COST", async () => {
    const plan = await explainPlan(
      "SELECT c.provincia, SUM(i.cantidad * i.precio_unitario) FROM pedidos_items i JOIN pedidos p ON p.id = i.pedido_id JOIN clientes c ON c.id = p.cliente_id GROUP BY c.provincia",
    );
    expect(plan["Total Cost"]).toBeGreaterThan(0);
    expect(plan["Total Cost"]).toBeLessThan(MAX_COST / 5);
  });

  it("rechaza empleados (permission denied al planificar)", async () => {
    await expect(validatePlan("SELECT nombre, salario FROM empleados")).resolves.toMatch(/permission denied for table empleados/);
  });

  it("rechaza el CROSS JOIN de 3 tablas por coste", async () => {
    await expect(
      validatePlan("SELECT * FROM pedidos CROSS JOIN pedidos_items CROSS JOIN clientes"),
    ).resolves.toMatch(/Coste estimado demasiado alto/);
  });

  it("rechaza SQL con sintaxis incorrecta devolviendo el motivo de Postgres", async () => {
    await expect(validatePlan("SELECT FROM WHERE")).resolves.toMatch(/syntax error/);
  });

  it("rechaza una columna inexistente", async () => {
    await expect(validatePlan("SELECT columna_inventada FROM pedidos")).resolves.toMatch(/columna_inventada/);
  });

  it("no ejecuta la consulta (EXPLAIN sin ANALYZE): una consulta de 5 s se planifica al instante", async () => {
    const t = Date.now();
    await validatePlan("SELECT pg_sleep(5)");
    expect(Date.now() - t).toBeLessThan(1500);
  });

  it("deja la conexión libre y usable tras un error", async () => {
    await validatePlan("SELECT FROM WHERE");
    await expect(validatePlan("SELECT 1")).resolves.toBeNull();
  });
});

describe("runSandboxed", () => {
  it("ejecuta una consulta normal y devuelve las filas sin truncar", async () => {
    const r = await runSandboxed("SELECT provincia, COUNT(*) AS n FROM clientes GROUP BY provincia ORDER BY provincia");
    expect(r.truncated).toBe(false);
    expect(r.rows).toHaveLength(6);
    expect(r.rows[0]).toEqual({ provincia: "Barcelona", n: "5" });
  });

  it("los NUMERIC llegan como texto exacto, sin pasar por float", async () => {
    const r = await runSandboxed("SELECT SUM(cantidad * precio_unitario) AS total FROM pedidos_items");
    expect(r.rows[0].total).toBe("159828.76");
  });

  it(`exactamente ${MAX_ROWS} filas: no está truncado`, async () => {
    const r = await runSandboxed(`SELECT * FROM generate_series(1, ${MAX_ROWS}) AS n`);
    expect(r.rows).toHaveLength(MAX_ROWS);
    expect(r.truncated).toBe(false);
  });

  it(`${MAX_ROWS + 1} filas: devuelve ${MAX_ROWS} y marca truncado`, async () => {
    const r = await runSandboxed(`SELECT * FROM generate_series(1, ${MAX_ROWS + 1}) AS n`);
    expect(r.rows).toHaveLength(MAX_ROWS);
    expect(r.truncated).toBe(true);
  });

  it("muchas más filas: sigue devolviendo MAX_ROWS y truncado", async () => {
    const r = await runSandboxed("SELECT * FROM generate_series(1, 100000) AS n");
    expect(r.rows).toHaveLength(MAX_ROWS);
    expect(r.truncated).toBe(true);
  });

  it("corta una consulta lenta a los 3 s (statement_timeout)", async () => {
    const t = Date.now();
    await expect(runSandboxed("SELECT pg_sleep(8)")).rejects.toThrow(/statement timeout/);
    const ms = Date.now() - t;
    expect(ms).toBeGreaterThanOrEqual(2900);
    expect(ms).toBeLessThan(5000);
  });

  it("tras un timeout la conexión vuelve al pool y la siguiente consulta funciona", async () => {
    const r = await runSandboxed("SELECT 1 AS uno");
    expect(r.rows).toEqual([{ uno: 1 }]);
  });

  it("propaga el error de Postgres si el SQL es inválido", async () => {
    await expect(runSandboxed("SELECT FROM WHERE")).rejects.toThrow(/syntax error/);
  });

  it("no deja transacciones abiertas ni conexiones colgadas, vaya bien o mal", async () => {
    await runSandboxed("SELECT 1").catch(() => {});
    await runSandboxed("SELECT FROM WHERE").catch(() => {});
    await runSandboxed("SELECT pg_sleep(8)").catch(() => {});
    expect(pool.waitingCount).toBe(0);
    expect(pool.idleCount).toBe(pool.totalCount); // todas las conexiones devueltas
    const open = await pool.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = 'lector' AND state LIKE 'idle in transaction%'",
    );
    expect(open.rows[0].n).toBe(0);
  });

  it("no puede escribir: los pedidos siguen siendo 100 tras intentarlo", async () => {
    await runSandboxed("WITH x AS (DELETE FROM pedidos RETURNING 1) SELECT * FROM x").catch(() => {});
    const r = await pool.query("SELECT count(*)::int AS n FROM pedidos");
    expect(r.rows[0].n).toBe(100);
  });
});

describe("pipeline completo contra la base de datos real (LLM falso)", () => {
  const llm = (draftSql: string, repairs: string[] = []) => {
    const deps = {
      draftSql: async () => ({ route: "sql" as const, reason: "r", sql: draftSql }),
      repairSql: async () => repairs.shift() ?? "DROP TABLE x",
      answerFromRows: async (_p: string, _s: string, rows: Record<string, unknown>[]) => JSON.stringify(rows),
    };
    return deps as unknown as LlmDeps;
  };

  it("SQL bueno: se ejecuta y devuelve los números exactos", async () => {
    const r = await answerQuestion("p", llm("SELECT COUNT(*) AS pedidos FROM pedidos"));
    expect(r).toMatchObject({ outcome: "sql", attempts: 1, answer: '[{"pedidos":"100"}]' });
  });

  it("rechazo de forma y reparación", async () => {
    const r = await answerQuestion("p", llm("SELECT COUNT(*) AS pedidos FROM pedidos;", ["SELECT COUNT(*) AS pedidos FROM pedidos"]));
    expect(r.attempts).toBe(2);
    expect(r.rejections.map((x) => x.layer)).toEqual(["forma"]);
  });

  it("rechazo de plan (empleados) y reparación", async () => {
    const r = await answerQuestion("p", llm("SELECT salario FROM empleados", ["SELECT COUNT(*) AS n FROM clientes"]));
    expect(r.rejections.map((x) => x.layer)).toEqual(["plan"]);
    expect(r.answer).toBe('[{"n":"30"}]');
  });

  it("error de ejecución (división por cero) se registra en la capa sandbox", async () => {
    const r = await answerQuestion("p", llm("SELECT 1 / (COUNT(*) - 100) AS x FROM pedidos", ["SELECT 1 AS x"]));
    expect(r.rejections.map((x) => x.layer)).toEqual(["sandbox"]);
    expect(r.rejections[0].error).toMatch(/division by zero/);
  });

  it("nunca se arregla: falla tras agotar las reparaciones y no cambia nada en la base de datos", async () => {
    const r = await answerQuestion("p", llm("DROP TABLE pedidos"));
    expect(r.outcome).toBe("failed");
    const n = await pool.query("SELECT count(*)::int AS n FROM pedidos");
    expect(n.rows[0].n).toBe(100);
  });
});
