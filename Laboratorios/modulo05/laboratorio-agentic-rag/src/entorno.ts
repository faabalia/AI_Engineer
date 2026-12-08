export interface Entorno {
  apiKey: string;
  baseUrl: string;
  modelo: string;
  modeloEmbedding: string;
}

const VARIABLES = {
  apiKey: "OPENAI_API_KEY",
  baseUrl: "OPENAI_BASE_URL",
  modelo: "MODELO",
  modeloEmbedding: "MODELO_EMBEDDING",
} as const;

/** Lee y valida las variables de entorno; falla pronto y con un mensaje claro. */
export function leerEntorno(env: Record<string, string | undefined>): Entorno {
  const faltan = Object.values(VARIABLES).filter((nombre) => !env[nombre]?.trim());
  if (faltan.length > 0) {
    throw new Error(`Faltan variables de entorno: ${faltan.join(", ")}`);
  }
  return {
    apiKey: env[VARIABLES.apiKey]!,
    baseUrl: env[VARIABLES.baseUrl]!,
    modelo: env[VARIABLES.modelo]!,
    modeloEmbedding: env[VARIABLES.modeloEmbedding]!,
  };
}
