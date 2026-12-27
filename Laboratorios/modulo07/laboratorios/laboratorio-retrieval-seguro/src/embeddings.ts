import OpenAI from "openai";

export type Embed = (texts: string[]) => Promise<number[][]>;

// Lo único que se usa del SDK; así los tests pueden pasar un cliente falso.
export type EmbeddingsClient = {
  embeddings: {
    create(body: { model: string; input: string[]; encoding_format: "float" }): PromiseLike<{
      data: { index: number; embedding: number[] }[];
    }>;
  };
};

const BATCH_SIZE = 32;

export function createEmbedder(client: EmbeddingsClient, model: string): Embed {
  return async (texts) => {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += BATCH_SIZE) {
      const input = texts.slice(start, start + BATCH_SIZE);
      // "float" es obligatorio: con el formato por defecto el servicio del
      // curso devuelve vectores que no sirven.
      const { data } = await client.embeddings.create({ model, input, encoding_format: "float" });
      const batch = [...data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
      if (batch.length !== input.length) throw new Error("La API no devolvió un vector por texto");
      vectors.push(...batch);
    }
    // Mejor fallar aquí que guardar vectores que luego no se pueden comparar.
    const size = vectors[0]?.length;
    const valid = vectors.every((v) => Array.isArray(v) && v.length === size && v.some((x) => x !== 0) && v.every(Number.isFinite));
    if (!valid) throw new Error("La API devolvió vectores no válidos");
    return vectors;
  };
}

export function createEmbedderFromEnv(): Embed {
  const { OPENAI_API_KEY, OPENAI_BASE_URL, MODELO_EMBEDDING } = process.env;
  if (!OPENAI_API_KEY || !OPENAI_BASE_URL || !MODELO_EMBEDDING) {
    throw new Error("Faltan OPENAI_API_KEY, OPENAI_BASE_URL o MODELO_EMBEDDING en .env");
  }
  return createEmbedder(new OpenAI({ apiKey: OPENAI_API_KEY, baseURL: OPENAI_BASE_URL }), MODELO_EMBEDDING);
}
