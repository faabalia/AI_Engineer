import { vi } from "vitest";

// Sustituye src/openai.ts en TODOS los tests:
//  - embeber devuelve vectores falsos (ver ayudas.ts), sin red.
//  - cliente.chat.completions.create es un espía que devuelve una respuesta fija.
// Cada test puede cambiar lo que devuelven con mockResolvedValueOnce, etc.
vi.mock("../src/openai.js", async () => {
  const { vectorFalso } = await import("./ayudas.js");
  return {
    MODELO: "modelo-falso",
    MODELO_EMBEDDING: "embedding-falso",
    embeber: vi.fn(async (textos: string[]) => textos.map(vectorFalso)),
    cliente: {
      chat: {
        completions: {
          create: vi.fn(async () => ({
            choices: [{ message: { content: "respuesta falsa" } }],
          })),
        },
      },
    },
  };
});
