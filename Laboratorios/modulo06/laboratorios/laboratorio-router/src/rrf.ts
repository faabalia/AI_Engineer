import type { Hit } from "./tipos.js";

// Reciprocal Rank Fusion: fusiona varias listas ordenadas en una sola, sin
// duplicados, ordenada por Σ 1 / (k + posición), con posiciones desde 1.
// Fusiona por posición y no por score porque los scores de cada buscador
// (coseno, ts_rank...) no están en la misma escala.
export function rrf(listas: Hit[][], k = 60): Hit[] {
  const fusionados = new Map<number, Hit>();

  for (const lista of listas) {
    lista.forEach((hit, indice) => {
      const aporte = 1 / (k + indice + 1);
      const previo = fusionados.get(hit.id);
      fusionados.set(hit.id, { ...(previo ?? hit), score: (previo?.score ?? 0) + aporte });
    });
  }

  // sort es estable: en un empate gana quien apareció antes.
  return [...fusionados.values()].sort((a, b) => b.score - a.score);
}
