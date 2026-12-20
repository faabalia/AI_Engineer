import { BUSINESS_RULES } from "./draft.js";
import { completeStructured } from "./llm.js";

const REPAIR_SCHEMA = {
  type: "object",
  properties: { sql: { type: "string" } },
  required: ["sql"],
  additionalProperties: false,
};

export function buildRepairSystemPrompt(esquema?: string): string {
  return `Eres un experto en SQL para PostgreSQL. Te daré una pregunta, el SQL que escribiste y el motivo por el que fue rechazado. Devuelve la versión corregida.
${esquema ? `\nEsquema de la base de datos (solo puedes usar estas tablas y columnas):\n${esquema}\n` : ""}
Reglas de negocio:
${BUSINESS_RULES}

Reglas para el SQL:
- Una única sentencia SELECT (o WITH ... SELECT), sin punto y coma.
- Sin comentarios (ni -- ni /* */).
- Solo las tablas y columnas del esquema; respeta el motivo del rechazo.
- Debe seguir respondiendo a la pregunta original.`;
}

export function buildRepairUserPrompt(pregunta: string, sql: string, error: string): string {
  return `Pregunta: ${pregunta}

Tu SQL anterior:
${sql}

Fue rechazado por este motivo:
${error}

Devuelve el SQL corregido.`;
}

/**
 * Le devuelve al modelo su SQL y el motivo del rechazo, y pide la versión corregida.
 * El resultado NO se da por bueno: el pipeline lo pasa otra vez por todas las validaciones.
 * `esquema` es opcional (la firma del enunciado no lo incluye), pero ayuda a corregir
 * errores de columnas o tablas inexistentes.
 */
export async function repairSql(
  pregunta: string,
  sql: string,
  error: string,
  esquema?: string,
): Promise<string> {
  const result = await completeStructured<{ sql: string }>(
    buildRepairSystemPrompt(esquema),
    buildRepairUserPrompt(pregunta, sql, error),
    "repair",
    REPAIR_SCHEMA,
  );
  return result.sql;
}
