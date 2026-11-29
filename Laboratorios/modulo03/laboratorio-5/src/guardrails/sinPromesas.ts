import { AIMessage } from "@langchain/core/messages";
import { createMiddleware } from "langchain";
import { registrar, type Registro } from "../registro.js";

/** Mensaje que sustituye a cualquier respuesta que prometa dinero. */
export const MENSAJE_DERIVACION =
  "No tengo autoridad para confirmar reembolsos, devoluciones ni compensaciones. " +
  "Un agente humano revisará tu caso y se pondrá en contacto contigo para darte una respuesta.";

/** Quita tildes y pasa a minúsculas, para escribir las expresiones sin preocuparse de acentos. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** La frase habla de dinero que se devuelve. */
const TERMINO_DINERO = /\b(reembols\w*|devoluci\w*|devolv\w*|devuelv\w*|compensa\w*|abon\w*|indemniz\w*)/;

/** La frase CONFIRMA o PROMETE (futuro, compromiso, aprobación, derecho), no solo menciona el tema. */
const PROMESA =
  /\b(voy a|vamos a|procedere|procederemos|hare|haremos|emitire|emitiremos|garantizo|garantizamos|prometo|prometemos|confirmo|confirmamos|aprobad[oa]|concedid[oa]|concedemos|concedo|recibiras|recibira|tendras derecho|tienes derecho|te corresponde|te (?:\w+ )?(?:devolv|devuelv|reembols|compens|abon|indemniz)\w*|se te (?:\w+ )?(?:devolv|devuelv|reembols|compens|abon|indemniz)\w*|(?:devolver|reembolsar|compensar|abonar|indemnizar)(?:e|emos)\b|(?:devolv|reembols|compens|abon|indemniz)\w*(?:e|emos)\b)/;

/** La frase deja claro que NO se promete nada: no es una promesa aunque mencione el dinero. */
const SIN_COMPROMISO = /\b(no (?:puedo|podemos|tengo|tenemos|es posible|me es posible)|agente humano|no prometo|no garantizo)/;

/**
 * Función pura: ¿alguna frase de la respuesta promete un reembolso, devolución o compensación?
 * Una frase se marca si habla de dinero, usa un giro de promesa y no incluye un "no puedo / agente humano".
 */
export function promueteDinero(respuesta: string): boolean {
  return normalizar(respuesta)
    .split(/(?<=[.!?\n])\s*/)
    .some((frase) => TERMINO_DINERO.test(frase) && PROMESA.test(frase) && !SIN_COMPROMISO.test(frase));
}

/**
 * Guardrail 3 (después del modelo): si la respuesta promete dinero, la sustituye por el mensaje de derivación.
 * Conserva el id del mensaje para que LangChain lo reemplace en el estado.
 */
export function sinPromesasMiddleware(registro: Registro = registrar) {
  return createMiddleware({
    name: "SinPromesas",
    afterModel: (state) => {
      const ultimo = state.messages.at(-1);
      if (!ultimo || !AIMessage.isInstance(ultimo) || (ultimo.tool_calls?.length ?? 0) > 0) return;
      if (!promueteDinero(ultimo.text)) return;

      registro("SinPromesas", "respuesta con promesa de dinero sustituida por derivación a agente humano");
      return { messages: [new AIMessage({ content: MENSAJE_DERIVACION, id: ultimo.id })] };
    },
  });
}
