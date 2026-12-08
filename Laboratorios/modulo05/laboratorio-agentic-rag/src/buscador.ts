import type { Documento } from "./corpus.js";
import type { Embedder, Indice } from "./indice.js";
import { similitudCoseno } from "./similitud.js";

export interface Resultado extends Documento {
  /** Similitud coseno con la consulta: más es mejor. */
  similitud: number;
}

/** Contrato que usan el naive y el agentic: no saben cómo se busca, solo que se puede. */
export type Search = (consulta: string, k: number) => Promise<Resultado[]>;

/** Buscador en memoria sobre un índice ya calculado. */
export function crearBuscador(
  corpus: readonly Documento[],
  indice: Indice,
  embed: Embedder,
): Search {
  const vectores = new Map(indice.documentos.map((e) => [e.id, e.vector]));
  return async (consulta, k) => {
    if (k <= 0) return [];
    const [vectorConsulta] = await embed([consulta]);
    if (!vectorConsulta) throw new Error("El servicio no devolvió el embedding de la consulta");
    return corpus
      .map((doc) => {
        const vector = vectores.get(doc.id);
        if (!vector) throw new Error(`El índice no contiene el documento ${doc.id}`);
        return { ...doc, similitud: similitudCoseno(vectorConsulta, vector) };
      })
      .sort((a, b) => b.similitud - a.similitud)
      .slice(0, k);
  };
}
