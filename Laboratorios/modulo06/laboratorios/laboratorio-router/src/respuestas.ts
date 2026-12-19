import { completar } from "./openai.js";
import { Fase } from "./traza.js";

// Respuestas de las rutas SIN búsqueda. Ninguna toca la base de datos ni los embeddings.

const INSTRUCCIONES_DIRECTA = `Eres el asistente de atención al cliente de Ciclos Brisa, una tienda online de bicicletas.
Responde en español, de forma amable y breve (máximo tres frases).
Si es un saludo o una despedida, responde con naturalidad y ofrece ayuda.
Si es una pregunta general sobre bicicletas, respóndela con conocimiento general.
No inventes datos de la tienda (precios, stock, plazos, políticas): si te los piden, di que puedes consultarlos si te pregunta por ello de forma concreta.`;

// Conversational: el modelo responde sin contexto de documentos.
export async function respuestaDirecta(pregunta: string, fase: Fase = Fase.nula()): Promise<string> {
  return completar(
    "respuesta-directa",
    [
      { role: "system", content: INSTRUCCIONES_DIRECTA },
      { role: "user", content: pregunta },
    ],
    fase,
  );
}

// Out of domain: rechazo fijo. No hace falta un modelo para decir siempre lo
// mismo: así cuesta 0 tokens y el comportamiento es predecible.
export const MENSAJE_RECHAZO =
  "Lo siento, solo puedo ayudarte con asuntos de Ciclos Brisa: productos, pedidos, envíos, devoluciones y garantías. Esa consulta queda fuera de lo que puedo responder.";

export async function respuestaRechazo(fase: Fase = Fase.nula()): Promise<string> {
  return fase.fase("respuesta-rechazo", {}, async () => MENSAJE_RECHAZO);
}
