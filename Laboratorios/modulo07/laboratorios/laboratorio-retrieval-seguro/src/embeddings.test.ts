import { describe, expect, it } from "vitest";
import { createEmbedder, type EmbeddingsClient } from "./embeddings.js";

// Cliente falso: devuelve los datos desordenados, como permite la API.
function fakeClient(vector = (text: string) => [Number(text), 1]) {
  const calls: Parameters<EmbeddingsClient["embeddings"]["create"]>[0][] = [];
  const client: EmbeddingsClient = {
    embeddings: {
      create: async (body) => {
        calls.push(body);
        return { data: body.input.map((text, index) => ({ index, embedding: vector(text) })).reverse() };
      },
    },
  };
  return { client, calls };
}

const texts = Array.from({ length: 70 }, (_, i) => String(i));

describe("createEmbedder", () => {
  it("pide lotes en formato float y conserva el orden", async () => {
    const { client, calls } = fakeClient();
    const vectors = await createEmbedder(client, "embed")(texts);
    expect(vectors.map((v) => v[0])).toEqual(texts.map(Number));
    expect(calls.map((c) => c.input.length)).toEqual([32, 32, 6]);
    expect(calls.every((c) => c.encoding_format === "float" && c.model === "embed")).toBe(true);
  });

  it("sin textos no llama a la API", async () => {
    const { client, calls } = fakeClient();
    expect(await createEmbedder(client, "embed")([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it.each([
    ["todo ceros", () => [0, 0]],
    ["vacío", () => []],
    ["con NaN", () => [NaN, 1]],
  ])("rechaza un vector %s", async (_name, vector) => {
    await expect(createEmbedder(fakeClient(vector).client, "embed")(["1"])).rejects.toThrow("no válidos");
  });
});
