import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerQuestion, montarContexto } from "../src/rag.js";
import { cliente } from "../src/openai.js"; // ya simulado por tests/setup.ts
import type { Resultado, Search } from "../src/tipos.js";

const crear = vi.mocked(cliente.chat.completions.create);

const resultadoA: Resultado = {
  id: 1,
  titulo: "Política antigua",
  fuente: "Reglamento",
  fecha: "2024-03-01",
  texto: "Preaviso de 30 días.",
  similitud: 0.4,
};
const resultadoB: Resultado = {
  id: 2,
  titulo: "Política nueva",
  fuente: "Reglamento",
  fecha: "2026-01-15",
  texto: "Preaviso de 7 días.",
  similitud: 0.3,
};

describe("montarContexto", () => {
  it("numera los fragmentos desde [1]", () => {
    const ctx = montarContexto([resultadoA, resultadoB]);
    expect(ctx).toContain("[1] Política antigua");
    expect(ctx).toContain("[2] Política nueva");
  });

  it("incluye fuente, fecha y texto de cada fragmento", () => {
    const ctx = montarContexto([resultadoA]);
    expect(ctx).toContain("fuente: Reglamento");
    expect(ctx).toContain("fecha: 2024-03-01");
    expect(ctx).toContain("Preaviso de 30 días.");
  });

  it("separa los fragmentos con una línea en blanco", () => {
    const ctx = montarContexto([resultadoA, resultadoB]);
    expect(ctx.split("\n\n")).toHaveLength(2);
  });

  it("con una lista vacía devuelve texto vacío", () => {
    expect(montarContexto([])).toBe("");
  });
});

describe("answerQuestion", () => {
  beforeEach(() => {
    crear.mockClear();
  });

  it("llama al buscador con la pregunta y el k recibidos", async () => {
    const search = vi.fn<Search>(async () => [resultadoA]);
    await answerQuestion(search, "¿cuánto preaviso?", 5);
    expect(search).toHaveBeenCalledExactlyOnceWith("¿cuánto preaviso?", 5);
  });

  it("devuelve la respuesta del modelo y los chunks usados", async () => {
    const search: Search = async () => [resultadoA, resultadoB];
    const salida = await answerQuestion(search, "¿cuánto preaviso?", 2);
    expect(salida.respuesta).toBe("respuesta falsa");
    expect(salida.resultados).toEqual([resultadoA, resultadoB]);
  });

  it("manda al modelo el contexto y la pregunta", async () => {
    const search: Search = async () => [resultadoA, resultadoB];
    await answerQuestion(search, "¿cuánto preaviso?", 2);

    expect(crear).toHaveBeenCalledTimes(1);
    const args = crear.mock.calls[0][0];
    const usuario = args.messages.find((m) => m.role === "user")!.content as string;
    expect(usuario).toContain("Preaviso de 30 días.");
    expect(usuario).toContain("Preaviso de 7 días.");
    expect(usuario).toContain("¿cuánto preaviso?");
  });

  it("el prompt de sistema obliga a usar solo el contexto y a priorizar la fecha reciente", async () => {
    await answerQuestion(async () => [resultadoA], "p", 1);
    const args = crear.mock.calls[0][0];
    const sistema = args.messages.find((m) => m.role === "system")!.content as string;
    expect(sistema).toContain("SOLO");
    expect(sistema).toMatch(/no tienes esa información/i);
    expect(sistema).toMatch(/fecha más reciente/i);
  });

  it("usa temperature 0 y el modelo configurado", async () => {
    await answerQuestion(async () => [resultadoA], "p", 1);
    const args = crear.mock.calls[0][0];
    expect(args.temperature).toBe(0);
    expect(args.model).toBe("modelo-falso");
  });

  it("si el modelo no devuelve contenido, la respuesta es un texto vacío", async () => {
    crear.mockResolvedValueOnce({ choices: [{ message: { content: null } }] } as never);
    const salida = await answerQuestion(async () => [resultadoA], "p", 1);
    expect(salida.respuesta).toBe("");
  });

  it("funciona con cualquier buscador: no depende del almacén", async () => {
    // Un buscador inventado en el momento, sin memoria ni pgvector.
    const buscadorQueSeaCual: Search = async (_p, k) => [resultadoB].slice(0, k);
    const salida = await answerQuestion(buscadorQueSeaCual, "p", 1);
    expect(salida.resultados).toEqual([resultadoB]);
  });
});
