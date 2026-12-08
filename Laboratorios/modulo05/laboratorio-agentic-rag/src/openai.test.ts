import { describe, expect, it, vi } from "vitest";
import { crearChat, crearEmbedder, type ClienteMinimo } from "./openai.js";

const cliente = (embeddings: unknown, completions: unknown) =>
  ({ embeddings: { create: embeddings }, chat: { completions: { create: completions } } }) as unknown as ClienteMinimo;

describe("crearEmbedder", () => {
  it("pide encoding_format float y devuelve los vectores en el orden de entrada", async () => {
    const create = vi.fn(async () => ({
      data: [
        { index: 1, embedding: [2, 2] },
        { index: 0, embedding: [1, 1] },
      ],
    }));
    const embed = crearEmbedder(cliente(create, vi.fn()), "emb");
    expect(await embed(["a", "b"])).toEqual([[1, 1], [2, 2]]);
    expect(create).toHaveBeenCalledWith({ model: "emb", input: ["a", "b"], encoding_format: "float" });
  });
  it("rechaza vectores no válidos (p. ej. texto base64 en lugar de números)", async () => {
    const create = vi.fn(async () => ({ data: [{ index: 0, embedding: "AAAA" }] }));
    await expect(crearEmbedder(cliente(create, vi.fn()), "emb")(["a"])).rejects.toThrow("no válidos");
  });
});

describe("crearChat", () => {
  it("traduce contenido, tool calls de tipo function y tokens", async () => {
    const create = vi.fn(async () => ({
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              { id: "t1", type: "function", function: { name: "buscar_documentacion", arguments: '{"consulta":"x"}' } },
              { id: "t2", type: "custom", custom: { name: "otra", input: "" } },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 4 },
    }));
    const chat = crearChat(cliente(vi.fn(), create), "m");
    const res = await chat({ mensajes: [{ role: "user", content: "hola" }] });
    expect(res).toEqual({
      contenido: null,
      llamadas: [{ id: "t1", nombre: "buscar_documentacion", argumentos: '{"consulta":"x"}' }],
      tokensEntrada: 10,
      tokensSalida: 4,
    });
    expect((create.mock.calls[0] as unknown[])[0]).not.toHaveProperty("tools");
  });
  it("tokens a 0 si el servicio no informa de usage, y falla sin choices", async () => {
    const ok = vi.fn(async () => ({ choices: [{ message: { content: "hola" } }] }));
    expect(await crearChat(cliente(vi.fn(), ok), "m")({ mensajes: [] })).toMatchObject({ tokensEntrada: 0, tokensSalida: 0 });
    const vacio = vi.fn(async () => ({ choices: [] }));
    await expect(crearChat(cliente(vi.fn(), vacio), "m")({ mensajes: [] })).rejects.toThrow("ninguna respuesta");
  });
});
