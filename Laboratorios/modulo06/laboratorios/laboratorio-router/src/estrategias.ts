// La configuración de las seis rutas, en un solo sitio.
// El pipeline lee de aquí: no hay `if (ruta === "comparative")` repartidos por
// el código. Para cambiar el comportamiento de una ruta se edita esta tabla.

export const RUTAS = ["factual", "lookup", "comparative", "vague", "conversational", "out_of_domain"] as const;
export type Ruta = (typeof RUTAS)[number];

export function esRuta(valor: unknown): valor is Ruta {
  return typeof valor === "string" && (RUTAS as readonly string[]).includes(valor);
}

export interface Estrategia {
  search: boolean; // ¿consulta la base de datos?
  rewrite: boolean; // ¿reescribe la pregunta antes de buscar?
  hybrid: boolean; // true = densa + palabras clave + RRF; false = solo densa
  rerank: boolean; // ¿reordena los candidatos con el juez de relevancia?
  candidatos: number; // cuántos candidatos recupera la búsqueda (antes de cortar)
  topN: number; // cuántos chunks ve el modelo al generar la respuesta
  // Cómo se responde: con los documentos recuperados, directamente (sin
  // contexto) o con un rechazo educado.
  respuesta: "documentos" | "directa" | "rechazo";
}

const TOP_N = 3;

export const STRATEGIES: Record<Ruta, Estrategia> = {
  factual: { search: true, rewrite: false, hybrid: false, rerank: false, candidatos: TOP_N, topN: TOP_N, respuesta: "documentos" },
  lookup: { search: true, rewrite: false, hybrid: true, rerank: false, candidatos: TOP_N, topN: TOP_N, respuesta: "documentos" },
  // 20 candidatos y luego re-ranking: si se cortara a 3 antes, no habría nada que reordenar.
  comparative: { search: true, rewrite: false, hybrid: false, rerank: true, candidatos: 20, topN: TOP_N, respuesta: "documentos" },
  vague: { search: true, rewrite: true, hybrid: false, rerank: false, candidatos: TOP_N, topN: TOP_N, respuesta: "documentos" },
  conversational: { search: false, rewrite: false, hybrid: false, rerank: false, candidatos: 0, topN: 0, respuesta: "directa" },
  out_of_domain: { search: false, rewrite: false, hybrid: false, rerank: false, candidatos: 0, topN: 0, respuesta: "rechazo" },
};

// Ruta de reserva: si el clasificador falla o inventa una ruta, se usa esta.
// Es la más barata de las que buscan y la que mejor cubre una pregunta clara.
export const RUTA_RESERVA: Ruta = "factual";

// La ruta contra la que se compara el ahorro del router: la más cara.
export const RUTA_MAS_CARA: Ruta = "comparative";
