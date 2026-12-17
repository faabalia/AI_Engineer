import { completar } from "./openai.js";
import type { Hit } from "./tipos.js";
import { Fase } from "./traza.js";

const CONTEXTO_TIENDA =
  "La base de conocimiento es la de una tienda online de bicicletas: fichas de producto con códigos exactos (precio y stock) y políticas de devoluciones, garantía, envíos y reembolsos redactadas con vocabulario formal.";

export interface Veredicto {
  rewrite: boolean;
  reason: string;
}

// El juez mira la pregunta y lo que ha devuelto la búsqueda densa y decide si
// merece la pena reescribir la pregunta y buscar de nuevo.
export async function judgeRewrite(pregunta: string, hits: Hit[], fase: Fase = Fase.nula()): Promise<Veredicto> {
  const resultados = hits
    .slice(0, 5)
    .map((h) => `- [${h.id}] ${h.titulo} (score ${h.score.toFixed(3)}): ${h.texto.slice(0, 160)}...`)
    .join("\n");

  const contenido = await completar(
    "juez-reescritura",
    [
      {
        role: "system",
        content: `Eres un evaluador de búsquedas. ${CONTEXTO_TIENDA}
Recibes la pregunta de un cliente y los resultados de una búsqueda semántica.
Responde rewrite=true si la pregunta es vaga, coloquial o ambigua, o si los resultados no parecen responderla; así se reescribirá la pregunta con un lenguaje más preciso.
Responde rewrite=false si la pregunta es clara y los resultados la responden con claridad.
En reason explica la decisión en una frase.`,
      },
      { role: "user", content: `PREGUNTA: ${pregunta}\n\nRESULTADOS:\n${resultados || "(ninguno)"}` },
    ],
    fase,
    {
      nombre: "veredicto",
      esquema: {
        type: "object",
        properties: { rewrite: { type: "boolean" }, reason: { type: "string" } },
        required: ["rewrite", "reason"],
        additionalProperties: false,
      },
    },
  );

  const veredicto = JSON.parse(contenido) as Partial<Veredicto>;
  if (typeof veredicto.rewrite !== "boolean" || typeof veredicto.reason !== "string") {
    throw new Error(`El juez devolvió una salida inválida: ${contenido}`);
  }
  return { rewrite: veredicto.rewrite, reason: veredicto.reason };
}

// Reescribe una pregunta coloquial como una consulta de búsqueda formal.
export async function rewriteQuery(pregunta: string, fase: Fase = Fase.nula()): Promise<string> {
  const reescrita = await completar(
    "reescritura",
    [
      {
        role: "system",
        content: `${CONTEXTO_TIENDA}
Reescribe la pregunta del cliente como una consulta de búsqueda clara y formal, usando el vocabulario formal con el que se redactan esas políticas (por ejemplo desistimiento, garantía, reembolso, defecto de origen, daños en el transporte).
Conserva exactamente cualquier código de producto. No respondas a la pregunta ni añadas datos nuevos.
Devuelve solo la consulta reescrita, sin comillas ni explicaciones.`,
      },
      { role: "user", content: pregunta },
    ],
    fase,
  );
  return reescrita.trim() || pregunta;
}

// Genera n variantes de la pregunta desde ángulos distintos (multi-query).
export async function expandQuery(pregunta: string, n: number, fase: Fase = Fase.nula()): Promise<string[]> {
  const contenido = await completar(
    "expansion-multiquery",
    [
      {
        role: "system",
        content: `${CONTEXTO_TIENDA}
Genera ${n} variantes de la pregunta del cliente para buscar en esa base de conocimiento, cada una desde un ángulo distinto: por ejemplo una con vocabulario formal o de política, otra centrada en el producto o los datos concretos, otra con sinónimos o la intención de fondo.
Conserva exactamente cualquier código de producto. No respondas a la pregunta.`,
      },
      { role: "user", content: pregunta },
    ],
    fase,
    {
      nombre: "variantes",
      esquema: {
        type: "object",
        properties: { variantes: { type: "array", items: { type: "string" } } },
        required: ["variantes"],
        additionalProperties: false,
      },
    },
  );

  const { variantes } = JSON.parse(contenido) as { variantes?: unknown };
  if (!Array.isArray(variantes) || variantes.some((v) => typeof v !== "string")) {
    throw new Error(`La expansión devolvió una salida inválida: ${contenido}`);
  }
  return (variantes as string[]).slice(0, n);
}

const INSTRUCCIONES = `Eres el asistente de atención al cliente de la tienda de bicicletas Ciclos Brisa.
Responde a la pregunta usando SOLO la información del CONTEXTO.
Reglas:
- Si el contexto no contiene la respuesta, di exactamente que no tienes esa información. No te inventes nada ni uses conocimiento propio.
- Responde en español, de forma breve, y cita el número del fragmento entre corchetes, por ejemplo [2].`;

export function montarContexto(hits: Hit[]): string {
  return hits.map((h, i) => `[${i + 1}] ${h.titulo}\n${h.texto}`).join("\n\n");
}

export async function generarRespuesta(pregunta: string, hits: Hit[], fase: Fase = Fase.nula()): Promise<string> {
  return completar(
    "generacion",
    [
      { role: "system", content: INSTRUCCIONES },
      { role: "user", content: `CONTEXTO:\n${montarContexto(hits)}\n\nPREGUNTA: ${pregunta}` },
    ],
    fase,
  );
}
