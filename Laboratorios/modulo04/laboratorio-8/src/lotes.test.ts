import { describe, expect, it, vi } from "vitest";
import { embedirPorLotes } from "./lotes.js";

const base = { tamano: 2, maxIntentos: 3, esperaBaseMs: 10, pausaEntreLotesMs: 0, esperar: async () => {} };
const falso = async (lote: string[]) => lote.map((t) => [t.length]);

describe("embedirPorLotes", () => {
  it("devuelve un vector por texto y en orden", async () => {
    expect(await embedirPorLotes(["a", "bb", "ccc"], falso, base)).toEqual([[1], [2], [3]]);
  });

  it("reintenta un lote que falla y continúa", async () => {
    const embedir = vi.fn(falso).mockRejectedValueOnce(new Error("429"));
    expect(await embedirPorLotes(["a", "bb"], embedir, base)).toEqual([[1], [2]]);
    expect(embedir).toHaveBeenCalledTimes(2);
  });

  it("propaga el error al agotar los intentos", async () => {
    const embedir = vi.fn().mockRejectedValue(new Error("429"));
    await expect(embedirPorLotes(["a"], embedir, base)).rejects.toThrow("429");
    expect(embedir).toHaveBeenCalledTimes(3);
  });
});
