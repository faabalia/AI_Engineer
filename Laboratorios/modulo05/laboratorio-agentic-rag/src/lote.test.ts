import { describe, expect, it, vi } from "vitest";
import type { Search } from "./buscador.js";
import type { Chat } from "./chat.js";
import { ejecutarLote, type Sistema } from "./lote.js";
import { leerArgumentosPreguntar, leerOpciones } from "./opciones.js";
import { preguntas } from "./preguntas.js";
import type { Traza } from "./traza.js";

const search: Search = async () => [];
const chat: Chat = async () => ({ contenido: "", llamadas: [], tokensEntrada: 0, tokensSalida: 0 });
const trazaDe = (pregunta: string, sistema: Traza["sistema"]): Traza => ({
  fecha: "2026-12-08T10:00:00.000Z", pregunta, sistema, busquedas: [], llamadasModelo: 1,
  tokensEntrada: 1, tokensSalida: 1, latenciaMs: 1, respuesta: "r", agotado: false,
});
const sistema = (nombre: Traza["sistema"], fallaEn?: string): Sistema => ({
  nombre,
  ejecutar: async (_s, pregunta) => {
    if (pregunta === fallaEn) throw new Error("429 Too Many Requests");
    return { respuesta: "r", traza: trazaDe(pregunta, nombre) };
  },
});
const dos = preguntas.slice(0, 2);

describe("ejecutarLote", () => {
  it("lanza pregunta x sistema x repeticiones y registra cada traza", async () => {
    const registradas: Traza[] = [];
    const r = await ejecutarLote({
      preguntas: dos, sistemas: [sistema("naive"), sistema("agentic")], repeticiones: 3, pausaMs: 0,
      search, chat, registrar: async (t) => void registradas.push(t), dormir: async () => {},
    });
    expect(r.ejecutadas).toBe(12);
    expect(registradas).toHaveLength(12);
    expect(r.errores).toEqual([]);
  });

  it("ordena por repetición: la repetición 1 completa antes de empezar la 2", async () => {
    const orden: string[] = [];
    await ejecutarLote({
      preguntas: dos, sistemas: [sistema("naive"), sistema("agentic")], repeticiones: 2, pausaMs: 0,
      search, chat, registrar: async (t) => void orden.push(`${t.pregunta}|${t.sistema}`), dormir: async () => {},
    });
    const primeraRonda = orden.slice(0, 4);
    expect(new Set(primeraRonda).size).toBe(4);
    expect(orden.slice(4)).toEqual(primeraRonda);
  });

  it("espera entre ejecuciones pero no antes de la primera", async () => {
    const dormir = vi.fn(async () => {});
    await ejecutarLote({
      preguntas: dos, sistemas: [sistema("naive")], repeticiones: 2, pausaMs: 4000,
      search, chat, registrar: async () => {}, dormir,
    });
    expect(dormir).toHaveBeenCalledTimes(3); // 4 ejecuciones -> 3 pausas
    expect(dormir).toHaveBeenCalledWith(4000);
  });

  it("un fallo se anota y el lote continúa", async () => {
    const registradas: Traza[] = [];
    const r = await ejecutarLote({
      preguntas: dos, sistemas: [sistema("naive", dos[0]!.pregunta)], repeticiones: 2, pausaMs: 0,
      search, chat, registrar: async (t) => void registradas.push(t), dormir: async () => {},
    });
    expect(r.ejecutadas).toBe(2);
    expect(r.errores).toHaveLength(2);
    expect(r.errores[0]).toMatchObject({ preguntaId: dos[0]!.id, sistema: "naive", repeticion: 1 });
    expect(r.errores[0]!.mensaje).toContain("429");
  });

  it("registra una línea de log por ejecución y marca los agotados", async () => {
    const lineas: string[] = [];
    const agotado: Sistema = {
      nombre: "agentic",
      ejecutar: async (_s, p) => ({ respuesta: "aviso", traza: { ...trazaDe(p, "agentic"), agotado: true } }),
    };
    await ejecutarLote({
      preguntas: dos.slice(0, 1), sistemas: [agotado], repeticiones: 1, pausaMs: 0,
      search, chat, registrar: async () => {}, dormir: async () => {}, log: (l) => lineas.push(l),
    });
    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toContain("[1/1]");
    expect(lineas[0]).toContain("AGOTADO");
  });
});

describe("leerOpciones", () => {
  it("usa 3 repeticiones, 4 s de pausa y trazas.json por defecto", () => {
    expect(leerOpciones([], preguntas)).toEqual({ repeticiones: 3, pausaMs: 4000, ids: undefined, salida: "trazas.json", prompt: "v1" });
  });
  it("lee todas las opciones", () => {
    expect(leerOpciones(["--repeticiones", "1", "--pausa", "0", "--preguntas", "p05, p07", "--salida", "x.json"], preguntas))
      .toEqual({ repeticiones: 1, pausaMs: 0, ids: ["p05", "p07"], salida: "x.json", prompt: "v1" });
  });
  it("rechaza valores no válidos y opciones desconocidas", () => {
    expect(() => leerOpciones(["--repeticiones", "0"], preguntas)).toThrow("entero >= 1");
    expect(() => leerOpciones(["--pausa", "-5"], preguntas)).toThrow("entero >= 0");
    expect(() => leerOpciones(["--preguntas", "p99"], preguntas)).toThrow("p99");
    expect(() => leerOpciones(["--salida"], preguntas)).toThrow("ruta");
    expect(() => leerOpciones(["--foo", "1"], preguntas)).toThrow("desconocida");
  });
  it("elige la versión del prompt del agente y rechaza versiones inexistentes", () => {
    expect(leerOpciones(["--prompt", "v2"], preguntas).prompt).toBe("v2");
    expect(() => leerOpciones(["--prompt", "v9"], preguntas)).toThrow("v1 o v2");
  });
});

describe("leerArgumentosPreguntar", () => {
  it("une las palabras de la pregunta y guarda en trazas.json por defecto", () => {
    expect(leerArgumentosPreguntar(["¿Cuánto", "cuesta", "el", "envío?"])).toEqual({
      pregunta: "¿Cuánto cuesta el envío?",
      salida: "trazas.json",
      prompt: "v1",
    });
  });
  it("acepta --salida antes o después de la pregunta", () => {
    expect(leerArgumentosPreguntar(["--salida", "x.json", "hola"])).toEqual({ pregunta: "hola", salida: "x.json", prompt: "v1" });
    expect(leerArgumentosPreguntar(["hola", "--salida", "x.json"])).toEqual({ pregunta: "hola", salida: "x.json", prompt: "v1" });
    expect(leerArgumentosPreguntar(["hola", "--prompt", "v2"]).prompt).toBe("v2");
  });
  it("falla sin pregunta o con --salida sin ruta", () => {
    expect(() => leerArgumentosPreguntar([])).toThrow("Falta la pregunta");
    expect(() => leerArgumentosPreguntar(["--salida", "x.json"])).toThrow("Falta la pregunta");
    expect(() => leerArgumentosPreguntar(["hola", "--salida"])).toThrow("necesita una ruta");
    expect(() => leerArgumentosPreguntar(["hola", "--prompt", "v9"])).toThrow("v1 o v2");
  });
});
