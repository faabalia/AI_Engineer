import { beforeEach, describe, expect, it, vi } from "vitest";
import { RUTAS } from "../src/estrategias.js";

const mocks = vi.hoisted(() => ({ completar: vi.fn() }));
vi.mock("../src/openai.js", () => ({ completar: mocks.completar }));

const { classifyQuery, parsearDecision, SYSTEM_PROMPT } = await import("../src/router.js");
const { Fase } = await import("../src/traza.js");

beforeEach(() => vi.resetAllMocks());

describe("parsearDecision", () => {
  it("lee una decisión válida", () => {
    expect(parsearDecision('{"strategy":"lookup","reason":"hay un código"}')).toEqual({
      strategy: "lookup",
      reason: "hay un código",
      fallback: false,
    });
  });

  it("devuelve null si no es JSON, no es un objeto o la ruta no existe", () => {
    expect(parsearDecision("esto no es json")).toBeNull();
    expect(parsearDecision("null")).toBeNull();
    expect(parsearDecision('"factual"')).toBeNull();
    expect(parsearDecision('{"strategy":"inventada","reason":"x"}')).toBeNull();
    expect(parsearDecision('{"reason":"sin ruta"}')).toBeNull();
  });
});

describe("classifyQuery", () => {
  it("devuelve la ruta del modelo y llama una sola vez, con esquema y la pregunta", async () => {
    mocks.completar.mockResolvedValue('{"strategy":"comparative","reason":"compara dos"}');
    const d = await classifyQuery("¿A o B?");
    expect(d).toEqual({ strategy: "comparative", reason: "compara dos", fallback: false });
    expect(mocks.completar).toHaveBeenCalledTimes(1);
    const [nombre, mensajes, , esquema] = mocks.completar.mock.calls[0];
    expect(nombre).toBe("clasificador");
    expect(mensajes[1]).toEqual({ role: "user", content: "¿A o B?" });
    expect(esquema.esquema.properties.strategy.enum).toEqual([...RUTAS]);
  });

  it("si la salida no se lee, usa factual, marca fallback y lo registra en la traza", async () => {
    mocks.completar.mockResolvedValue("lo siento, no puedo");
    const fase = Fase.nula();
    const espia = vi.spyOn(fase, "fase");
    const d = await classifyQuery("hola", fase);
    expect(d.strategy).toBe("factual");
    expect(d.fallback).toBe(true);
    expect(espia.mock.calls.map((c) => c[0])).toContain("clasificador-fallback");
  });

  it("si la ruta no existe, también cae a factual", async () => {
    mocks.completar.mockResolvedValue('{"strategy":"magia","reason":"x"}');
    expect((await classifyQuery("x")).strategy).toBe("factual");
  });

  it("el prompt describe las seis rutas", () => {
    for (const ruta of RUTAS) expect(SYSTEM_PROMPT).toContain(`- ${ruta}:`);
  });
});
