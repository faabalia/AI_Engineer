import { beforeEach, describe, expect, it, vi } from "vitest";

// La base de datos se sustituye por versiones falsas: aquí probamos la LÓGICA del pipeline
// (orden de capas, reparaciones, intentos), no Postgres. validateShape sí es el real.
vi.mock("../../src/schema.js", () => ({ describeTables: vi.fn(async () => "ESQUEMA-FALSO") }));
vi.mock("../../src/validate-plan.js", () => ({ validatePlan: vi.fn(async () => null) }));
vi.mock("../../src/sandbox.js", () => ({
  runSandboxed: vi.fn(async () => ({ rows: [{ pedidos: "100" }], truncated: false })),
}));

import { MAX_REPAIRS } from "../../src/config.js";
import { answerQuestion, checkAndRun, type LlmDeps } from "../../src/pipeline.js";
import { runSandboxed } from "../../src/sandbox.js";
import { validatePlan } from "../../src/validate-plan.js";

const OK_SQL = "SELECT COUNT(*) AS pedidos FROM pedidos";

/** LLM falso: el borrador y las reparaciones se leen de una lista, y todo queda registrado. */
function fakeLlm(draft: { route: "sql" | "documents"; sql: string }, repairs: string[] = []) {
  const deps = {
    draftSql: vi.fn(async () => ({ ...draft, reason: "motivo-falso" })),
    repairSql: vi.fn(async () => repairs.shift() ?? "DROP TABLE nunca_se_arregla"),
    answerFromRows: vi.fn(async () => "RESPUESTA-FALSA"),
  };
  return { deps, typed: deps as unknown as LlmDeps };
}

beforeEach(() => {
  vi.mocked(validatePlan).mockReset().mockResolvedValue(null);
  vi.mocked(runSandboxed).mockReset().mockResolvedValue({ rows: [{ pedidos: "100" }], truncated: false });
});

describe("checkAndRun: las capas se aplican en orden y paran en la primera que rechaza", () => {
  it("rechazo de forma: no llega ni al plan ni al sandbox", async () => {
    const r = await checkAndRun("DROP TABLE pedidos");
    expect(r).toMatchObject({ ok: false, rejection: { layer: "forma" } });
    expect(validatePlan).not.toHaveBeenCalled();
    expect(runSandboxed).not.toHaveBeenCalled();
  });

  it("rechazo de plan: no llega al sandbox", async () => {
    vi.mocked(validatePlan).mockResolvedValue("coste alto");
    const r = await checkAndRun(OK_SQL);
    expect(r).toMatchObject({ ok: false, rejection: { layer: "plan", error: "coste alto" } });
    expect(runSandboxed).not.toHaveBeenCalled();
  });

  it("error del sandbox se registra como capa sandbox", async () => {
    vi.mocked(runSandboxed).mockRejectedValue(new Error("canceling statement due to statement timeout"));
    const r = await checkAndRun(OK_SQL);
    expect(r).toMatchObject({ ok: false, rejection: { layer: "sandbox", error: /timeout/ } });
  });

  it("si todo pasa devuelve el resultado del sandbox", async () => {
    const r = await checkAndRun(OK_SQL);
    expect(r).toMatchObject({ ok: true, result: { rows: [{ pedidos: "100" }], truncated: false } });
  });
});

describe("answerQuestion", () => {
  it("SQL correcto a la primera: 1 intento, sin rechazos y sin llamar a repairSql", async () => {
    const { deps, typed } = fakeLlm({ route: "sql", sql: OK_SQL });
    const r = await answerQuestion("¿cuántos pedidos?", typed);
    expect(r).toMatchObject({ outcome: "sql", answer: "RESPUESTA-FALSA", sql: OK_SQL, attempts: 1, rejections: [] });
    expect(deps.repairSql).not.toHaveBeenCalled();
  });

  it("pasa el esquema al borrador", async () => {
    const { deps, typed } = fakeLlm({ route: "sql", sql: OK_SQL });
    await answerQuestion("pregunta", typed);
    expect(deps.draftSql).toHaveBeenCalledWith("pregunta", "ESQUEMA-FALSO");
  });

  it("route documents: responde que va al RAG y no toca nada más", async () => {
    const { deps, typed } = fakeLlm({ route: "documents", sql: "" });
    const r = await answerQuestion("política de devoluciones", typed);
    expect(r).toMatchObject({ outcome: "documents", sql: "", attempts: 0, rejections: [] });
    expect(r.answer).toMatch(/RAG de documentos/);
    expect(deps.repairSql).not.toHaveBeenCalled();
    expect(deps.answerFromRows).not.toHaveBeenCalled();
    expect(validatePlan).not.toHaveBeenCalled();
    expect(runSandboxed).not.toHaveBeenCalled();
  });

  it("rechazo de forma y reparación: 2 intentos y se registra la capa", async () => {
    const { deps, typed } = fakeLlm({ route: "sql", sql: OK_SQL + ";" }, [OK_SQL]);
    const r = await answerQuestion("p", typed);
    expect(r).toMatchObject({ outcome: "sql", sql: OK_SQL, attempts: 2 });
    expect(r.rejections).toHaveLength(1);
    expect(r.rejections[0]).toMatchObject({ layer: "forma", sql: OK_SQL + ";" });
    expect(deps.repairSql).toHaveBeenCalledTimes(1);
  });

  it("a repairSql le llegan la pregunta, el SQL rechazado, el motivo y el esquema", async () => {
    const { deps, typed } = fakeLlm({ route: "sql", sql: OK_SQL + ";" }, [OK_SQL]);
    await answerQuestion("mi pregunta", typed);
    expect(deps.repairSql).toHaveBeenCalledWith("mi pregunta", OK_SQL + ";", expect.stringMatching(/;/), "ESQUEMA-FALSO");
  });

  it("la versión reparada vuelve a pasar por TODAS las capas", async () => {
    vi.mocked(validatePlan)
      .mockResolvedValueOnce("tabla no permitida") // la primera versión falla en el plan
      .mockResolvedValueOnce(null); // la reparada pasa
    const { typed } = fakeLlm({ route: "sql", sql: "SELECT salario FROM empleados" }, [OK_SQL]);
    const r = await answerQuestion("p", typed);
    expect(r).toMatchObject({ outcome: "sql", attempts: 2 });
    expect(r.rejections.map((x) => x.layer)).toEqual(["plan"]);
    expect(validatePlan).toHaveBeenCalledTimes(2);
  });

  it("una reparación peligrosa también se rechaza (el LLM no tiene la última palabra)", async () => {
    const { typed } = fakeLlm({ route: "sql", sql: OK_SQL + ";" }, ["DELETE FROM pedidos", OK_SQL]);
    const r = await answerQuestion("p", typed);
    expect(r.outcome).toBe("sql");
    expect(r.attempts).toBe(3);
    expect(r.rejections.map((x) => x.layer)).toEqual(["forma", "forma"]);
    expect(runSandboxed).toHaveBeenCalledTimes(1); // solo la versión buena llegó a ejecutarse
    expect(runSandboxed).toHaveBeenCalledWith(OK_SQL);
  });

  it("registra la capa de cada rechazo, en orden", async () => {
    vi.mocked(validatePlan).mockResolvedValueOnce("coste alto").mockResolvedValue(null);
    vi.mocked(runSandboxed).mockRejectedValueOnce(new Error("boom")).mockResolvedValue({ rows: [], truncated: false });
    const { typed } = fakeLlm({ route: "sql", sql: "DROP TABLE x" }, [OK_SQL, OK_SQL, OK_SQL]);
    // forma (DROP) -> plan (coste alto) -> sandbox (boom) -> agotado
    const r = await answerQuestion("p", typed);
    expect(r.rejections.map((x) => x.layer)).toEqual(["forma", "plan", "sandbox"]);
    expect(r.outcome).toBe("failed");
  });

  it("agota MAX_REPAIRS: outcome failed, MAX_REPAIRS reparaciones y MAX_REPAIRS+1 intentos", async () => {
    const { deps, typed } = fakeLlm({ route: "sql", sql: "DROP TABLE pedidos" });
    const r = await answerQuestion("p", typed);
    expect(r.outcome).toBe("failed");
    expect(r.attempts).toBe(MAX_REPAIRS + 1);
    expect(deps.repairSql).toHaveBeenCalledTimes(MAX_REPAIRS);
    expect(r.rejections).toHaveLength(MAX_REPAIRS + 1);
    expect(r.answer).toMatch(/No he podido contestar/);
    expect(deps.answerFromRows).not.toHaveBeenCalled();
    expect(runSandboxed).not.toHaveBeenCalled();
  });

  it("SQL vacío del borrador se trata como rechazo de forma y se repara", async () => {
    const { typed } = fakeLlm({ route: "sql", sql: "" }, [OK_SQL]);
    const r = await answerQuestion("p", typed);
    expect(r).toMatchObject({ outcome: "sql", attempts: 2 });
    expect(r.rejections[0].layer).toBe("forma");
  });

  it("pasa a answerFromRows las filas y el aviso de truncado", async () => {
    const filas = Array.from({ length: 500 }, (_, i) => ({ n: String(i) }));
    vi.mocked(runSandboxed).mockResolvedValue({ rows: filas, truncated: true });
    const { deps, typed } = fakeLlm({ route: "sql", sql: "SELECT n FROM x" });
    await answerQuestion("p", typed);
    expect(deps.answerFromRows).toHaveBeenCalledWith("p", "SELECT n FROM x", filas, true);
  });

  it("los errores del LLM en el borrador se propagan (no se tragan)", async () => {
    const { deps, typed } = fakeLlm({ route: "sql", sql: OK_SQL });
    deps.draftSql.mockRejectedValue(new Error("429 del proxy"));
    await expect(answerQuestion("p", typed)).rejects.toThrow(/429/);
  });
});
