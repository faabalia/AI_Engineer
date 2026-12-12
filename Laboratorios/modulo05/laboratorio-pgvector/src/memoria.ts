import { corpus, textoIndexable } from "./corpus.js";
import { embeber } from "./openai.js";
import type { Resultado, Search } from "./tipos.js";

// Similitud coseno a mano: producto escalar / (norma(a) * norma(b)).
// Mide el ángulo entre dos vectores, no su longitud: 1 = misma dirección,
// 0 = sin relación, -1 = direcciones opuestas.
export function coseno(a: number[], b: number[]): number {
  let punto = 0;
  let normaA = 0;
  let normaB = 0;
  for (let i = 0; i < a.length; i++) {
    punto += a[i] * b[i];
    normaA += a[i] * a[i];
    normaB += b[i] * b[i];
  }
  return punto / (Math.sqrt(normaA) * Math.sqrt(normaB));
}

// Crea un buscador que guarda los vectores en un array en memoria.
// Calcula los embeddings del corpus UNA vez, al crearse.
export async function createMemorySearch(): Promise<Search> {
  const vectores = await embeber(corpus.map(textoIndexable));

  return async (pregunta, k) => {
    const [vectorPregunta] = await embeber([pregunta]);

    const resultados: Resultado[] = corpus.map((d, i) => ({
      id: d.id,
      titulo: d.titulo,
      fuente: d.fuente,
      fecha: d.fecha,
      texto: d.texto,
      similitud: coseno(vectorPregunta, vectores[i]),
    }));

    return resultados.sort((x, y) => y.similitud - x.similitud).slice(0, k);
  };
}
