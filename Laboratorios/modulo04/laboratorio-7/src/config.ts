/** Configuración leída del entorno. Se recibe `env` para poder testearla sin tocar process.env. */
export interface Config {
  apiKey: string;
  baseUrl: string;
  modeloEmbedding: string;
  qdrantUrl: string;
  coleccion: string;
}

export function leerConfig(env: Record<string, string | undefined>): Config {
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Falta OPENAI_API_KEY en el entorno (revisa tu .env).");
  }
  return {
    apiKey,
    baseUrl: env.OPENAI_BASE_URL?.trim() || "https://ai.commitacademy.io/v1",
    modeloEmbedding: (env.MODELO ?? env.EMBEDDING_MODEL)?.trim() || "embed",
    qdrantUrl: env.QDRANT_URL?.trim() || "http://localhost:6333",
    coleccion: env.COLLECTION?.trim() || "textos-lab7",
  };
}
