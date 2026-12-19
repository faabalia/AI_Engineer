import "dotenv/config";
import OpenAI from "openai";
import { Fase } from "./traza.js";

export const cliente = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

export const MODELO = process.env.MODELO ?? "fast";
export const MODELO_EMBEDDING = process.env.MODELO_EMBEDDING ?? "embed";

// Convierte textos en vectores. encoding_format: "float" es obligatorio: con el
// formato por defecto el servicio del curso devuelve vectores que no sirven.
export async function embeber(textos: string[], fase: Fase = Fase.nula()): Promise<number[][]> {
  return fase.fase(
    "embedding",
    { textos: textos.length === 1 ? textos[0] : `${textos.length} textos` },
    async (f) => {
      const respuesta = await cliente.embeddings.create({
        model: MODELO_EMBEDDING,
        input: textos,
        encoding_format: "float",
      });
      f.usar({ input: respuesta.usage?.prompt_tokens ?? 0, output: 0 });
      return respuesta.data.map((d) => d.embedding);
    },
    { modelo: MODELO_EMBEDDING, salida: (v) => `${v.length} vector(es) de ${v[0]?.length ?? 0} dimensiones` },
  );
}

type Mensajes = OpenAI.Chat.Completions.ChatCompletionMessageParam[];

export interface EsquemaJson {
  nombre: string;
  esquema: Record<string, unknown>;
}

// Una llamada al modelo de chat registrada como generation. Con `esquema` la
// salida es JSON que cumple ese esquema (salida estructurada).
export async function completar(
  nombre: string,
  mensajes: Mensajes,
  fase: Fase = Fase.nula(),
  esquema?: EsquemaJson,
): Promise<string> {
  return fase.fase(
    nombre,
    mensajes,
    async (f) => {
      const respuesta = await cliente.chat.completions.create({
        model: MODELO,
        temperature: 0,
        messages: mensajes,
        ...(esquema
          ? {
              response_format: {
                type: "json_schema" as const,
                json_schema: { name: esquema.nombre, strict: true, schema: esquema.esquema },
              },
            }
          : {}),
      });
      f.usar({
        input: respuesta.usage?.prompt_tokens ?? 0,
        output: respuesta.usage?.completion_tokens ?? 0,
      });
      return respuesta.choices[0].message.content ?? "";
    },
    { modelo: MODELO },
  );
}
