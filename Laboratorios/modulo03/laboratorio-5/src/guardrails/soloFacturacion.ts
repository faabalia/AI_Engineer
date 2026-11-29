import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createMiddleware } from "langchain";
import { registrar, type Registro } from "../registro.js";

/** Mensaje con el que el agente termina cuando la petición no trata de facturación. */
export const MENSAJE_FUERA_DE_TEMA =
  "¡Hola! Aquí solo puedo ayudarte con temas de facturación: dudas sobre una factura, cobros duplicados o incorrectos, " +
  "métodos de pago, fechas de cargo o cómo descargar tus facturas. ¿Puedo ayudarte con alguno de ellos?";

const PROMPT_CLASIFICADOR =
  "Eres un clasificador. Decide si el mensaje del usuario trata de facturación " +
  "(facturas, cobros, pagos, cargos, suscripciones, reembolsos, métodos de pago). " +
  "Responde únicamente con SI o NO, sin ninguna palabra más.";

/**
 * Interpreta la respuesta del clasificador. Criterio estricto: solo es afirmativa si empieza por "sí"/"si".
 * Cualquier otra cosa (NO, texto raro, vacío) cuenta como "no trata de facturación".
 */
export function esAfirmativa(respuesta: string): boolean {
  // `\b` de JavaScript solo entiende letras ASCII y fallaría tras la "í"; por eso se usa una condición Unicode.
  return /^\s*s[ií](?!\p{L})/iu.test(respuesta);
}

/**
 * Guardrail 2 (antes del modelo): pregunta al modelo clasificador (`fast`) si la petición es de facturación.
 * Si no lo es, añade el mensaje amable y salta al final (`jumpTo: "end"`): la llamada principal nunca ocurre.
 * `canJumpTo` es obligatorio para poder usar `jumpTo` en un hook.
 * Si la llamada al clasificador falla, el error se propaga: el agente no responde en vez de saltarse el filtro.
 */
export function soloFacturacionMiddleware(clasificador: BaseChatModel, registro: Registro = registrar) {
  return createMiddleware({
    name: "SoloFacturacion",
    beforeModel: {
      canJumpTo: ["end"],
      hook: async (state) => {
        const ultimo = state.messages.findLast((m) => HumanMessage.isInstance(m));
        if (!ultimo) return;

        const respuesta = await clasificador.invoke([new SystemMessage(PROMPT_CLASIFICADOR), new HumanMessage(ultimo.text)]);
        if (esAfirmativa(respuesta.text)) return;

        registro("SoloFacturacion", "petición fuera de facturación: respuesta amable sin llamar al modelo principal");
        return { messages: [new AIMessage(MENSAJE_FUERA_DE_TEMA)], jumpTo: "end" as const };
      },
    },
  });
}
