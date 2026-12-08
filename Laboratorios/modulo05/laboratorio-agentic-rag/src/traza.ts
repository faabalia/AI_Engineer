import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

export interface Busqueda {
  consulta: string;
  /** Ids de los chunks que devolvió, en orden de similitud. */
  ids: string[];
}

export interface Traza {
  /** Momento en que empezó la ejecución (ISO 8601, UTC). */
  fecha: string;
  pregunta: string;
  sistema: "naive" | "agentic";
  busquedas: Busqueda[];
  llamadasModelo: number;
  /** Suma de todas las llamadas al modelo (no incluye los embeddings de las consultas). */
  tokensEntrada: number;
  tokensSalida: number;
  latenciaMs: number;
  respuesta: string;
  /** true si el agente agotó las iteraciones y devolvió un aviso en vez de una respuesta. */
  agotado: boolean;
}

/** Resultado de un sistema RAG: la respuesta y su traza. Quien llama decide si la guarda. */
export interface Resultado {
  respuesta: string;
  traza: Traza;
}

/** Añade la traza al array JSON de `ruta` (lo crea si no existe). */
export async function registrarTraza(ruta: string, traza: Traza): Promise<void> {
  const previas: Traza[] = existsSync(ruta) ? JSON.parse(await readFile(ruta, "utf8")) : [];
  previas.push(traza);
  await writeFile(ruta, JSON.stringify(previas, null, 2) + "\n", "utf8");
}
