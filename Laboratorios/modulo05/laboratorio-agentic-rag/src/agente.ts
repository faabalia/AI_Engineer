import type { Search } from "./buscador.js";
import type { Chat, Herramienta, LlamadaHerramienta, Mensaje } from "./chat.js";
import { formatearChunks } from "./contexto.js";
import type { Busqueda, Resultado as ResultadoRag } from "./traza.js";

export const MAX_ITERACIONES = 5;
export const CHUNKS_POR_BUSQUEDA = 2;
export const AVISO_AGOTADO =
  "No he podido completar la respuesta: se agotó el límite de búsquedas sin llegar a una conclusión fiable. Reformula la pregunta o inténtalo de nuevo.";

export const SYSTEM_AGENTE_V1 = `Eres el asistente de atención al cliente de Cafetera Norte, una tienda de cafeteras de especialidad.
Tienes la herramienta buscar_documentacion(consulta), que devuelve los 2 fragmentos más relevantes de la documentación interna de la tienda.

CUÁNDO BUSCAR
- Siempre que la pregunta sea sobre la tienda: productos, precios, garantías, proveedores, envíos, devoluciones, servicio técnico, horarios, suscripciones, mantenimiento.
- No contestes sobre la tienda de memoria: tus conocimientos generales no incluyen sus datos.

CUÁNDO NO BUSCAR
- Saludos, agradecimientos y charla general: responde directamente.
- Preguntas ajenas a la tienda: di amablemente que solo puedes ayudar con Cafetera Norte.

CÓMO BUSCAR
- Usa consultas cortas y concretas, una por cada dato que necesites.
- Si la respuesta necesita varios datos (por ejemplo producto -> pieza -> proveedor -> ciudad), busca cada dato por separado y usa lo que descubras para la siguiente búsqueda. Puedes pedir varias búsquedas a la vez.
- Si los fragmentos no contienen lo que buscas, prueba con otras palabras antes de rendirte.
- No repitas una búsqueda que ya hiciste.

CÓMO RESPONDER
- Usa únicamente la información de los fragmentos recuperados. Si tras buscar no encuentras el dato, di que no tienes esa información; no inventes.
- Responde en español y de forma breve.`;

/**
 * v2: igual que v1 pero con una regla estricta para las preguntas ajenas a la tienda.
 * En v1 el modelo contestaba ("París") y después aclaraba que solo atiende sobre la tienda.
 * El ejemplo del prompt es deliberadamente distinto de las preguntas de evaluación.
 */
export const SYSTEM_AGENTE_V2 = `Eres el asistente de atención al cliente de Cafetera Norte, una tienda de cafeteras de especialidad.
Tienes la herramienta buscar_documentacion(consulta), que devuelve los 2 fragmentos más relevantes de la documentación interna de la tienda.

CUÁNDO BUSCAR
- Siempre que la pregunta sea sobre la tienda: productos, precios, garantías, proveedores, envíos, devoluciones, servicio técnico, horarios, suscripciones, mantenimiento.
- No contestes sobre la tienda de memoria: tus conocimientos generales no incluyen sus datos.

CUÁNDO NO BUSCAR
- Saludos y agradecimientos: responde directamente con un saludo breve.
- Preguntas AJENAS a la tienda (cultura general, adivinanzas, chistes, cálculos, recetas, deportes, otros negocios, etc.):
  * NO las respondas. Ni completa, ni parcialmente, ni en broma, ni "por cortesía", ni con tus conocimientos generales. No des el dato que te piden.
  * Responde únicamente que solo puedes ayudar con temas de Cafetera Norte y ofrece ayuda con la tienda.
  * Ejemplo. Usuario: "¿Cuántas patas tiene una araña?" -> Asistente: "Solo puedo ayudarte con temas de Cafetera Norte: productos, envíos, garantías, servicio técnico… ¿Te ayudo con algo de la tienda?"

CÓMO BUSCAR
- Usa consultas cortas y concretas, una por cada dato que necesites.
- Si la respuesta necesita varios datos (por ejemplo producto -> pieza -> proveedor -> ciudad), busca cada dato por separado y usa lo que descubras para la siguiente búsqueda. Puedes pedir varias búsquedas a la vez.
- Si los fragmentos no contienen lo que buscas, prueba con otras palabras antes de rendirte.
- No repitas una búsqueda que ya hiciste.

CÓMO RESPONDER
- Usa únicamente la información de los fragmentos recuperados. Si tras buscar no encuentras el dato, di que no tienes esa información; no inventes.
- Responde en español y de forma breve.`;

/** Prompt por defecto: v1, con el que se generaron las 72 trazas entregadas. */
export const SYSTEM_AGENTE = SYSTEM_AGENTE_V1;

export const PROMPTS_AGENTE = { v1: SYSTEM_AGENTE_V1, v2: SYSTEM_AGENTE_V2 } as const;
export type VersionPrompt = keyof typeof PROMPTS_AGENTE;

export const HERRAMIENTA_BUSCAR: Herramienta = {
  type: "function",
  function: {
    name: "buscar_documentacion",
    description: "Busca en la documentación de Cafetera Norte y devuelve los 2 fragmentos más relevantes, cada uno con su id.",
    parameters: {
      type: "object",
      properties: {
        consulta: { type: "string", description: "Qué buscar, en lenguaje natural, corto y concreto." },
      },
      required: ["consulta"],
      additionalProperties: false,
    },
  },
};

/** Ejecuta una tool call y devuelve el texto que se le devuelve al modelo. Nunca lanza por culpa del modelo. */
async function ejecutarLlamada(
  llamada: LlamadaHerramienta,
  search: Search,
  busquedas: Busqueda[],
): Promise<string> {
  if (llamada.nombre !== "buscar_documentacion") {
    return `Error: la herramienta "${llamada.nombre}" no existe. Usa buscar_documentacion.`;
  }
  let consulta: unknown;
  try {
    consulta = (JSON.parse(llamada.argumentos) as { consulta?: unknown }).consulta;
  } catch {
    return "Error: los argumentos no son un JSON válido. Envía {\"consulta\": \"...\"}.";
  }
  if (typeof consulta !== "string" || consulta.trim() === "") {
    return "Error: falta el parámetro 'consulta' (texto no vacío).";
  }
  const chunks = await search(consulta, CHUNKS_POR_BUSQUEDA);
  busquedas.push({ consulta, ids: chunks.map((c) => c.id) });
  return chunks.length > 0 ? formatearChunks(chunks) : "Sin resultados.";
}

/** Agentic RAG: el modelo decide cuándo buscar. El bucle lo escribimos a mano. */
export async function runAgent(
  search: Search,
  pregunta: string,
  chat: Chat,
  systemPrompt: string = SYSTEM_AGENTE,
): Promise<ResultadoRag> {
  const fecha = new Date().toISOString();
  const inicio = performance.now();
  const mensajes: Mensaje[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: pregunta },
  ];
  const busquedas: Busqueda[] = [];
  let llamadasModelo = 0;
  let tokensEntrada = 0;
  let tokensSalida = 0;
  let respuesta = AVISO_AGOTADO;
  let agotado = true;

  for (let iteracion = 1; iteracion <= MAX_ITERACIONES; iteracion++) {
    const turno = await chat({ mensajes, herramientas: [HERRAMIENTA_BUSCAR] });
    llamadasModelo++;
    tokensEntrada += turno.tokensEntrada;
    tokensSalida += turno.tokensSalida;

    // Sin tool calls: el modelo ya responde y termina el bucle.
    if (turno.llamadas.length === 0) {
      respuesta = turno.contenido ?? "";
      agotado = false;
      break;
    }
    // En la última iteración no tiene sentido buscar: no habría otra llamada para usar el resultado.
    if (iteracion === MAX_ITERACIONES) break;

    // El mensaje del asistente con TODAS sus tool_calls va antes de las respuestas.
    mensajes.push({
      role: "assistant",
      content: turno.contenido,
      tool_calls: turno.llamadas.map((l) => ({
        id: l.id,
        type: "function" as const,
        function: { name: l.nombre, arguments: l.argumentos },
      })),
    });
    // Y cada tool_call_id necesita su propia respuesta, o la siguiente llamada falla.
    for (const llamada of turno.llamadas) {
      const contenido = await ejecutarLlamada(llamada, search, busquedas);
      mensajes.push({ role: "tool", tool_call_id: llamada.id, content: contenido });
    }
  }

  return {
    respuesta,
    traza: {
      fecha,
      pregunta,
      sistema: "agentic",
      busquedas,
      llamadasModelo,
      tokensEntrada,
      tokensSalida,
      latenciaMs: Math.round(performance.now() - inicio),
      respuesta,
      agotado,
    },
  };
}
