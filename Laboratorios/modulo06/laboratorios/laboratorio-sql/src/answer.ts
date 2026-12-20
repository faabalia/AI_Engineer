import { MAX_ROWS } from "./config.js";
import { completeText } from "./llm.js";

export function buildAnswerSystemPrompt(): string {
  return `Eres un asistente que responde preguntas de negocio a partir del resultado de una consulta SQL.

Reglas:
- Responde en el idioma de la pregunta.
- Usa SOLO los datos de las filas que te doy. No inventes ni supongas nada más.
- Da los números exactos tal cual aparecen, sin redondear, sin abreviar y sin cambiar los decimales.
- Si el resultado está truncado, avisa claramente de que solo se muestran las primeras ${MAX_ROWS} filas y que hay más.
- Si no hay filas, di que no hay datos para esa pregunta.
- Sé conciso: responde a la pregunta y, si son varias filas, preséntalas como lista.`;
}

export function buildAnswerUserPrompt(
  pregunta: string,
  sql: string,
  filas: Record<string, unknown>[],
  truncado: boolean,
): string {
  return `Pregunta: ${pregunta}

SQL ejecutado:
${sql}

Filas devueltas (${filas.length}):
${JSON.stringify(filas)}

Resultado truncado: ${truncado ? "SÍ" : "no"}`;
}

/** Convierte las filas en una respuesta en lenguaje natural. Este LLM solo formatea: no decide nada. */
export async function answerFromRows(
  pregunta: string,
  sql: string,
  filas: Record<string, unknown>[],
  truncado: boolean,
): Promise<string> {
  return completeText(buildAnswerSystemPrompt(), buildAnswerUserPrompt(pregunta, sql, filas, truncado));
}
