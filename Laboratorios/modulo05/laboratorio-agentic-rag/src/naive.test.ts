import { describe, expect, it, vi } from "vitest";
import type { Resultado, Search } from "./buscador.js";
import type { Chat } from "./chat.js";
import { answerQuestion, K_NAIVE } from "./naive.js";

const chunk = (id: string): Resultado => ({
  id, titulo: `T ${id}`, fuente: `${id}.md`, fecha: "2026-01-01", texto: `texto ${id}`, similitud: 0.9,
});

describe("answerQuestion (naive)", () => {
  it("busca una sola vez con k=3, llama una vez al modelo y mete el contexto en el prompt", async () => {
    const search: Search = vi.fn(async (_c, k) => [chunk("a"), chunk("b"), chunk("c"), chunk("d")].slice(0, k));
    const chat: Chat = vi.fn(async () => ({ contenido: "respuesta", llamadas: [], tokensEntrada: 50, tokensSalida: 5 }));

    const r = await answerQuestion(search, "¿pregunta?", chat);

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith("¿pregunta?", K_NAIVE);
    expect(K_NAIVE).toBe(3);
    expect(chat).toHaveBeenCalledTimes(1);
    const { mensajes, herramientas } = vi.mocked(chat).mock.calls[0]![0];
    expect(herramientas).toBeUndefined();
    expect(JSON.stringify(mensajes)).toContain("[id: a]");
    expect(JSON.stringify(mensajes)).not.toContain("[id: d]");
    expect(r.respuesta).toBe("respuesta");
    expect(r.traza).toMatchObject({
      pregunta: "¿pregunta?",
      sistema: "naive",
      busquedas: [{ consulta: "¿pregunta?", ids: ["a", "b", "c"] }],
      llamadasModelo: 1,
      tokensEntrada: 50,
      tokensSalida: 5,
      agotado: false,
    });
    expect(r.traza.latenciaMs).toBeGreaterThanOrEqual(0);
    expect(new Date(r.traza.fecha).toISOString()).toBe(r.traza.fecha);
  });

  it("acepta otro k", async () => {
    const search: Search = vi.fn(async () => []);
    const chat: Chat = async () => ({ contenido: null, llamadas: [], tokensEntrada: 0, tokensSalida: 0 });
    const r = await answerQuestion(search, "q", chat, 5);
    expect(search).toHaveBeenCalledWith("q", 5);
    expect(r.respuesta).toBe("");
  });
});
