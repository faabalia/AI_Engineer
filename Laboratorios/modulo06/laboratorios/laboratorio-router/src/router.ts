import { esRuta, RUTA_RESERVA, RUTAS, type Ruta } from "./estrategias.js";
import { completar } from "./openai.js";
import { Fase } from "./traza.js";

export interface Decision {
  strategy: Ruta;
  reason: string;
  fallback: boolean; // true si el clasificador falló y se usó la ruta de reserva
}

// El system prompt es lo que más se va a afinar en este laboratorio: describe la
// tienda y cada ruta con un ejemplo. Los ejemplos NO son preguntas del archivo
// de prueba: si lo fueran, la evaluación mediría memoria y no generalización.
export const SYSTEM_PROMPT = `Eres el clasificador de consultas de Ciclos Brisa, una tienda online de bicicletas.
Su base de conocimiento tiene fichas de producto (bicicletas, cascos, faros, candados; cada una con un código como BK-310, CS-45 o SKU-LUZ310, precio y stock) y políticas de la tienda (devoluciones, garantía, envíos, reembolsos, pagos, montaje, seguro antirrobo, puntos de fidelidad).

Tu única tarea es elegir la ruta de búsqueda para la pregunta del cliente. No respondas a la pregunta.

Rutas:
- factual: la respuesta está en un documento y la pregunta es clara y está bien formulada. Ejemplo: "¿Cuánto cuesta la revisión anual?"
- lookup: la pregunta es clara y pide un dato concreto de un código de producto, un número de pedido o una fecha. Ejemplo: "¿Cuál es el stock del candado CND-90?"
- comparative: compara productos u opciones entre sí (diferencias, cuál es mejor, A frente a B), o pide una respuesta precisa que reúne información de varios documentos. Ejemplo: "¿Qué casco me conviene más para ciudad, el urbano o el de montaña?"
- vague: la pregunta es ambigua, incompleta o coloquial, y hay que interpretarla antes de buscar. Ejemplo: "lo de los puntos, ¿cómo era?"
- conversational: un saludo, una despedida, o una pregunta general sobre bicicletas o ciclismo (cómo funcionan, consejos, mantenimiento básico) que se contesta sin consultar ningún documento de la tienda. Ejemplos: "¡Gracias, muy amable!" y "¿Cada cuánto conviene engrasar la cadena?"
- out_of_domain: no tiene nada que ver con la tienda ni con las bicicletas. Ejemplo: "¿Cuántos habitantes tiene Japón?"

Reglas de prioridad cuando varias rutas encajan:
1. Un código, un número o una fecha NO bastan para elegir lookup: manda la intención de la pregunta. Si compara dos o más opciones, es comparative aunque lleve códigos (ejemplo: "¿Es mejor el candado CND-90 o contratar Brisa Protege?"). Si está formulada de forma coloquial o ambigua, es vague aunque lleve un código (ejemplo: "oye, lo del casco CS-54, ¿lo puedo cambiar o qué?"). Solo es lookup si la pregunta es clara y pide un dato concreto de ese código, pedido o fecha.
2. Las bicicletas y el ciclismo SÍ pertenecen al dominio de la tienda. Una pregunta general sobre bicicletas que no depende de los documentos de la tienda es conversational, no out_of_domain. Reserva out_of_domain para temas que no tienen relación con bicicletas ni con la tienda.

Devuelve strategy con exactamente una de las rutas y reason con una frase breve que explique por qué.`;

const ESQUEMA = {
  nombre: "decision_ruta",
  esquema: {
    type: "object",
    properties: {
      strategy: { type: "string", enum: [...RUTAS] },
      reason: { type: "string" },
    },
    required: ["strategy", "reason"],
    additionalProperties: false,
  },
};

// Convierte el texto del modelo en una Decisión. Devuelve null si no se puede
// leer o si la ruta no existe: el que llama decide qué hacer (ruta de reserva).
export function parsearDecision(contenido: string): Decision | null {
  let datos: unknown;
  try {
    datos = JSON.parse(contenido);
  } catch {
    return null;
  }
  if (typeof datos !== "object" || datos === null) return null;
  const { strategy, reason } = datos as Record<string, unknown>;
  if (!esRuta(strategy)) return null;
  return { strategy, reason: typeof reason === "string" ? reason : "", fallback: false };
}

// Solo decide: no responde. Usa el modelo rápido con salida estructurada.
// Si la salida es ilegible o la ruta no existe, cae a la ruta de reserva y lo
// deja anotado en la traza como una fase "clasificador-fallback".
export async function classifyQuery(pregunta: string, fase: Fase = Fase.nula()): Promise<Decision> {
  const contenido = await completar(
    "clasificador",
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: pregunta },
    ],
    fase,
    ESQUEMA,
  );

  const decision = parsearDecision(contenido);
  if (decision) return decision;

  const motivo = `Salida del clasificador no válida: ${contenido.slice(0, 200)}`;
  await fase.fase("clasificador-fallback", { contenido, rutaReserva: RUTA_RESERVA }, async () => motivo);
  return { strategy: RUTA_RESERVA, reason: motivo, fallback: true };
}
