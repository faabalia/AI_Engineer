import { beforeEach, describe, expect, it, vi } from "vitest";

// Ninguna llamada real: el cliente del LLM se sustituye. Probamos los prompts y cómo se tratan las respuestas.
vi.mock("../../src/llm.js", () => ({
  completeStructured: vi.fn(),
  completeText: vi.fn(),
}));

import { buildAnswerSystemPrompt, buildAnswerUserPrompt, answerFromRows } from "../../src/answer.js";
import { BUSINESS_RULES, buildDraftSystemPrompt, draftSql } from "../../src/draft.js";
import { completeStructured, completeText } from "../../src/llm.js";
import { buildRepairSystemPrompt, buildRepairUserPrompt, repairSql } from "../../src/repair.js";

beforeEach(() => {
  vi.mocked(completeStructured).mockReset();
  vi.mocked(completeText).mockReset();
});

describe("reglas de negocio", () => {
  it("la facturación excluye los cancelados", () => {
    expect(BUSINESS_RULES).toMatch(/EXCLUYE los pedidos cancelados/);
  });

  it("la facturación se calcula con cantidad * precio_unitario", () => {
    expect(BUSINESS_RULES).toMatch(/cantidad \* precio_unitario/);
  });
});

describe("prompt del borrador", () => {
  const prompt = buildDraftSystemPrompt("Tabla x:\n  - a integer", "2026-12-20");

  it("incluye la fecha de hoy", () => expect(prompt).toContain("2026-12-20"));
  it("incluye el esquema", () => expect(prompt).toContain("Tabla x:\n  - a integer"));
  it("incluye las reglas de negocio", () => expect(prompt).toContain(BUSINESS_RULES));
  it("explica las dos rutas", () => {
    expect(prompt).toContain('"sql"');
    expect(prompt).toContain('"documents"');
  });
  it("pide una sola sentencia, sin comentarios ni punto y coma", () => {
    expect(prompt).toMatch(/sin punto y coma/);
    expect(prompt).toMatch(/Sin comentarios/);
  });
});

describe("draftSql", () => {
  it("devuelve el borrador del modelo", async () => {
    vi.mocked(completeStructured).mockResolvedValue({ route: "sql", reason: "r", sql: "SELECT 1" });
    await expect(draftSql("pregunta", "esquema")).resolves.toEqual({ route: "sql", reason: "r", sql: "SELECT 1" });
  });

  it("acepta la ruta documents", async () => {
    vi.mocked(completeStructured).mockResolvedValue({ route: "documents", reason: "política", sql: "" });
    await expect(draftSql("p", "e")).resolves.toMatchObject({ route: "documents", sql: "" });
  });

  it("rechaza una ruta inventada por el modelo", async () => {
    vi.mocked(completeStructured).mockResolvedValue({ route: "otra", reason: "r", sql: "" });
    await expect(draftSql("p", "e")).rejects.toThrow(/Ruta no válida/);
  });

  it("la pregunta va como mensaje de usuario y el esquema y la fecha de hoy en el del sistema", async () => {
    vi.mocked(completeStructured).mockResolvedValue({ route: "sql", reason: "r", sql: "SELECT 1" });
    await draftSql("mi pregunta", "ESQUEMA-X");
    const [system, user, name, schema] = vi.mocked(completeStructured).mock.calls[0];
    expect(user).toBe("mi pregunta");
    expect(system).toContain("ESQUEMA-X");
    expect(system).toContain(new Date().toISOString().slice(0, 10));
    expect(name).toBe("draft");
    // El JSON Schema obliga a los tres campos y no admite más
    expect(schema).toMatchObject({ required: ["route", "reason", "sql"], additionalProperties: false });
  });
});

describe("repairSql", () => {
  it("el prompt de usuario lleva la pregunta, el SQL anterior y el motivo del rechazo", () => {
    const p = buildRepairUserPrompt("¿cuántos?", "SELECT 1;", "No se permite ';'");
    expect(p).toContain("¿cuántos?");
    expect(p).toContain("SELECT 1;");
    expect(p).toContain("No se permite ';'");
  });

  it("el prompt del sistema incluye el esquema si se da, y siempre las reglas de negocio", () => {
    expect(buildRepairSystemPrompt("ESQUEMA-X")).toContain("ESQUEMA-X");
    expect(buildRepairSystemPrompt()).not.toContain("Esquema de la base de datos");
    expect(buildRepairSystemPrompt()).toContain(BUSINESS_RULES);
  });

  it("devuelve solo el campo sql de la respuesta", async () => {
    vi.mocked(completeStructured).mockResolvedValue({ sql: "SELECT 2" });
    await expect(repairSql("p", "SELECT 1;", "motivo")).resolves.toBe("SELECT 2");
  });

  it("pide salida estructurada con un único campo sql", async () => {
    vi.mocked(completeStructured).mockResolvedValue({ sql: "SELECT 2" });
    await repairSql("p", "SELECT 1;", "motivo", "esquema");
    const [, , name, schema] = vi.mocked(completeStructured).mock.calls[0];
    expect(name).toBe("repair");
    expect(schema).toMatchObject({ required: ["sql"], additionalProperties: false });
  });
});

describe("answerFromRows", () => {
  it("el prompt exige números exactos y avisar del truncado", () => {
    const s = buildAnswerSystemPrompt();
    expect(s).toMatch(/exactos/);
    expect(s).toMatch(/sin redondear/);
    expect(s).toMatch(/truncado/);
  });

  it("el prompt de usuario incluye pregunta, SQL, número de filas y las filas", () => {
    const p = buildAnswerUserPrompt("¿total?", "SELECT 1", [{ total: "159828.76" }], false);
    expect(p).toContain("¿total?");
    expect(p).toContain("SELECT 1");
    expect(p).toContain("(1)");
    expect(p).toContain('"159828.76"');
  });

  it("marca el truncado con SÍ y el no truncado con no", () => {
    expect(buildAnswerUserPrompt("p", "s", [], true)).toContain("Resultado truncado: SÍ");
    expect(buildAnswerUserPrompt("p", "s", [], false)).toContain("Resultado truncado: no");
  });

  it("devuelve el texto del modelo", async () => {
    vi.mocked(completeText).mockResolvedValue("Hay 100 pedidos");
    await expect(answerFromRows("p", "s", [{ n: "100" }], false)).resolves.toBe("Hay 100 pedidos");
  });
});
