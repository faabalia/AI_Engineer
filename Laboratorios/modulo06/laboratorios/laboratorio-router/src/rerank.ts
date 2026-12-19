import { resumenHits } from "./busqueda.js";
import { completar } from "./openai.js";
import type { Hit } from "./tipos.js";
import { Fase } from "./traza.js";

export const SYSTEM_PROMPT_RERANK = `Eres un juez de relevancia para el buscador de Ciclos Brisa, una tienda online de bicicletas.
Recibes una pregunta y una lista de fragmentos numerados. Puntúa de 0 a 10 cuánto ayuda cada fragmento a responder la pregunta:
- 10: contiene directamente la información que se pide.
- 5: está relacionado y aporta parte de lo que se pide.
- 0: no tiene relación con la pregunta.
Puntúa TODOS los fragmentos, cada uno por separado y sin tener en cuenta el orden en que aparecen. Devuelve un objeto por fragmento con su número (indice) y su puntuación.`;

export const ESQUEMA_RERANK = {
  nombre: "puntuaciones_relevancia",
  esquema: {
    type: "object",
    properties: {
      puntuaciones: {
        type: "array",
        items: {
          type: "object",
          properties: { indice: { type: "integer" }, puntuacion: { type: "number" } },
          required: ["indice", "puntuacion"],
          additionalProperties: false,
        },
      },
    },
    required: ["puntuaciones"],
    additionalProperties: false,
  },
};

export interface Puntuacion {
  indice: number; // 1..n, el número con el que se le mostró el candidato al juez
  puntuacion: number; // 0..10
}

// Lee la respuesta del juez. Devuelve null si no es el formato esperado.
export function parsearPuntuaciones(contenido: string): Puntuacion[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(contenido);
  } catch {
    return null;
  }
  const lista = (datos as { puntuaciones?: unknown } | null)?.puntuaciones;
  if (!Array.isArray(lista)) return null;
  const resultado: Puntuacion[] = [];
  for (const p of lista) {
    if (typeof p?.indice !== "number" || typeof p?.puntuacion !== "number") return null;
    resultado.push({ indice: p.indice, puntuacion: p.puntuacion });
  }
  return resultado;
}

// Ordena los candidatos por puntuación (de mayor a menor) y devuelve los topN.
// El juez es un modelo y puede saltarse un candidato, repetir un número o
// inventarse uno: aquí se vuelve a un resultado seguro.
//  - Índice fuera de rango: se ignora.
//  - Índice repetido: vale la primera puntuación.
//  - Candidato sin puntuar: 0.
//  - Puntuación fuera de 0..10: se recorta.
// Los empates se resuelven por el orden original (el sort es estable), así que
// si el juez no aporta nada, queda el orden de la búsqueda.
export function ordenarPorPuntuacion(candidatos: Hit[], puntuaciones: Puntuacion[], topN: number): Hit[] {
  const porIndice = new Map<number, number>();
  for (const { indice, puntuacion } of puntuaciones) {
    if (!Number.isInteger(indice) || indice < 1 || indice > candidatos.length) continue;
    if (!porIndice.has(indice)) porIndice.set(indice, Math.min(10, Math.max(0, puntuacion)));
  }
  return candidatos
    .map((hit, i) => ({ ...hit, score: porIndice.get(i + 1) ?? 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

// Re-ranking: el modelo del curso hace de juez. Recibe la pregunta y todos los
// candidatos numerados y puntúa cada uno de 0 a 10. En los hits devueltos, `score`
// pasa a ser esa puntuación (0..10). Si el juez devuelve algo ilegible, se
// conserva el orden de la búsqueda y se anota en la traza.
export async function rerank(
  pregunta: string,
  candidatos: Hit[],
  topN: number,
  fase: Fase = Fase.nula(),
): Promise<Hit[]> {
  if (candidatos.length === 0) return [];

  return fase.fase(
    "reranking",
    { pregunta, candidatos: candidatos.length, topN },
    async (f) => {
      const lista = candidatos.map((h, i) => `[${i + 1}] ${h.titulo}\n${h.texto}`).join("\n\n");
      const contenido = await completar(
        "juez-relevancia",
        [
          { role: "system", content: SYSTEM_PROMPT_RERANK },
          { role: "user", content: `PREGUNTA: ${pregunta}\n\nFRAGMENTOS:\n${lista}` },
        ],
        f,
        ESQUEMA_RERANK,
      );

      const puntuaciones = parsearPuntuaciones(contenido);
      if (!puntuaciones) {
        await f.fase("reranking-fallback", { contenido: contenido.slice(0, 200) }, async () => "se conserva el orden de la búsqueda");
        return candidatos.slice(0, topN);
      }
      return ordenarPorPuntuacion(candidatos, puntuaciones, topN);
    },
    { salida: resumenHits },
  );
}
