import OpenAI from "openai";
import type { Chat } from "./chat.js";
import type { Entorno } from "./entorno.js";
import type { Embedder } from "./indice.js";

export function crearClienteOpenAI(entorno: Entorno): OpenAI {
  return new OpenAI({ apiKey: entorno.apiKey, baseURL: entorno.baseUrl });
}

/** Subconjunto del cliente que usamos: permite probar los adaptadores sin red. */
export type ClienteMinimo = Pick<OpenAI, "chat" | "embeddings">;

export function crearEmbedder(cliente: ClienteMinimo, modelo: string): Embedder {
  return async (textos) => {
    const respuesta = await cliente.embeddings.create({
      model: modelo,
      input: textos,
      // Con el formato por defecto el servicio del curso devuelve vectores inservibles.
      encoding_format: "float",
    });
    const vectores = [...respuesta.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
    if (vectores.length !== textos.length || vectores.some((v) => !Array.isArray(v) || v.length === 0)) {
      throw new Error("El servicio de embeddings devolvió vectores no válidos");
    }
    return vectores;
  };
}

export function crearChat(cliente: ClienteMinimo, modelo: string): Chat {
  return async ({ mensajes, herramientas }) => {
    const respuesta = await cliente.chat.completions.create({
      model: modelo,
      messages: mensajes,
      ...(herramientas ? { tools: herramientas } : {}),
    });
    const mensaje = respuesta.choices[0]?.message;
    if (!mensaje) throw new Error("El modelo no devolvió ninguna respuesta");
    return {
      contenido: mensaje.content,
      // Solo nos interesan las tool calls de tipo "function" (existe también el tipo "custom").
      llamadas: (mensaje.tool_calls ?? []).flatMap((tc) =>
        tc.type === "function" ? [{ id: tc.id, nombre: tc.function.name, argumentos: tc.function.arguments }] : [],
      ),
      tokensEntrada: respuesta.usage?.prompt_tokens ?? 0,
      tokensSalida: respuesta.usage?.completion_tokens ?? 0,
    };
  };
}
