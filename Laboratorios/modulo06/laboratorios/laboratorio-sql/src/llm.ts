import OpenAI from "openai";
import { MODEL, requireEnv } from "./config.js";

// El cliente apunta al proxy del curso (OPENAI_BASE_URL), compatible con la API de OpenAI.
export const client = new OpenAI({
  apiKey: requireEnv("OPENAI_API_KEY"),
  baseURL: requireEnv("OPENAI_BASE_URL"),
});

/**
 * Pide al modelo una respuesta que cumpla un JSON Schema (salida estructurada).
 * Con strict: true el modelo está obligado a devolver exactamente esos campos, sin texto extra.
 */
export async function completeStructured<T>(
  system: string,
  user: string,
  schemaName: string,
  schema: Record<string, unknown>,
): Promise<T> {
  const completion = await client.chat.completions.create({
    model: MODEL,
    temperature: 0,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: schemaName, strict: true, schema },
    },
  });
  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("El modelo no devolvió contenido");
  return JSON.parse(content) as T;
}

/** Respuesta de texto libre (la usará la fase final, answerFromRows). */
export async function completeText(system: string, user: string): Promise<string> {
  const completion = await client.chat.completions.create({
    model: MODEL,
    temperature: 0,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return completion.choices[0]?.message?.content?.trim() ?? "";
}
