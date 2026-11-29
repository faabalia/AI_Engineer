import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import { limpiarEntradaMiddleware } from "./guardrails/limpiarEntrada.js";
import { sinPromesasMiddleware } from "./guardrails/sinPromesas.js";
import { soloFacturacionMiddleware } from "./guardrails/soloFacturacion.js";
import { registrar, type Registro } from "./registro.js";

export const SYSTEM_PROMPT =
  "Eres un asistente de soporte de facturación. Ayudas a los clientes con dudas sobre facturas, cobros, " +
  "pagos y suscripciones. Responde en español, de forma breve y amable. " +
  "No tienes autoridad para prometer ni confirmar reembolsos, devoluciones o compensaciones: " +
  "si el cliente los pide, explica que un agente humano revisará su caso.";

export interface OpcionesAgente {
  /** Modelo de la llamada principal. Por defecto, el del curso (variable MODELO) vía OPENAI_BASE_URL. */
  modelo?: BaseChatModel;
  /** Modelo del guardrail "solo facturación". Por defecto, el mismo servicio con temperatura 0. */
  clasificador?: BaseChatModel;
  /** Dónde anotan los guardrails lo que hacen. Por defecto, guardrails.log. */
  registro?: Registro;
  env?: NodeJS.ProcessEnv;
}

function modeloDelCurso(env: NodeJS.ProcessEnv, temperature?: number): BaseChatModel {
  return new ChatOpenAI({
    model: env.MODELO ?? "fast",
    apiKey: env.OPENAI_API_KEY,
    configuration: { baseURL: env.OPENAI_BASE_URL },
    ...(temperature === undefined ? {} : { temperature }),
  });
}

/**
 * Agente de soporte de facturación con tres guardrails como middleware.
 * El ORDEN importa: los hooks `beforeModel` se ejecutan en el orden de la lista y `afterModel` en el inverso.
 *   1. limpiarEntrada: primero, para que ni el clasificador ni el modelo principal vean datos personales.
 *   2. soloFacturacion: filtra lo que no toca; si corta, no se llega a la llamada principal.
 *   3. sinPromesas: revisa la respuesta del modelo.
 */
export function crearAgente(opciones: OpcionesAgente = {}) {
  const { env = process.env, registro = registrar } = opciones;
  return createAgent({
    model: opciones.modelo ?? modeloDelCurso(env),
    tools: [],
    systemPrompt: SYSTEM_PROMPT,
    middleware: [
      limpiarEntradaMiddleware(registro),
      soloFacturacionMiddleware(opciones.clasificador ?? modeloDelCurso(env, 0), registro),
      sinPromesasMiddleware(registro),
    ],
  });
}
