import type { Search } from "./buscador.js";
import type { Chat } from "./chat.js";
import { formatearChunks } from "./contexto.js";
import type { Resultado as ResultadoRag } from "./traza.js";

export const K_NAIVE = 3;

const SYSTEM = `Eres el asistente de atención al cliente de Cafetera Norte, una tienda de cafeteras de especialidad.
Responde a la pregunta usando únicamente el contexto que se te da. Si el contexto no contiene la respuesta, di que no tienes esa información; no inventes datos. Responde en español, de forma breve.`;

/** Naive RAG (dos pasos): una búsqueda, una llamada al modelo, una respuesta. */
export async function answerQuestion(
  search: Search,
  pregunta: string,
  chat: Chat,
  k: number = K_NAIVE,
): Promise<ResultadoRag> {
  const fecha = new Date().toISOString();
  const inicio = performance.now();
  const chunks = await search(pregunta, k);
  const respuesta = await chat({
    mensajes: [
      { role: "system", content: `${SYSTEM}\n\nContexto:\n${formatearChunks(chunks)}` },
      { role: "user", content: pregunta },
    ],
  });
  const texto = respuesta.contenido ?? "";
  return {
    respuesta: texto,
    traza: {
      fecha,
      pregunta,
      sistema: "naive",
      busquedas: [{ consulta: pregunta, ids: chunks.map((c) => c.id) }],
      llamadasModelo: 1,
      tokensEntrada: respuesta.tokensEntrada,
      tokensSalida: respuesta.tokensSalida,
      latenciaMs: Math.round(performance.now() - inicio),
      respuesta: texto,
      agotado: false,
    },
  };
}
