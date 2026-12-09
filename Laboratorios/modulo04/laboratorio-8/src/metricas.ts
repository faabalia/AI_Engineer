/** Similitud coseno entre dos vectores (1 = misma dirección). */
export function cosenoEntre(a: number[], b: number[]): number {
  let punto = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    punto += x * y;
    na += x * x;
    nb += y * y;
  }
  return punto / (Math.sqrt(na) * Math.sqrt(nb));
}

export function media(valores: number[]): number {
  if (valores.length === 0) return NaN;
  return valores.reduce((suma, v) => suma + v, 0) / valores.length;
}

/** Recall@k: qué proporción de los ids exactos recuperó la búsqueda aproximada. */
export function recall(exactos: Array<string | number>, aproximados: Array<string | number>): number {
  if (exactos.length === 0) return NaN;
  const obtenidos = new Set(aproximados);
  return exactos.filter((id) => obtenidos.has(id)).length / exactos.length;
}

/** Similitud coseno media entre todos los pares de un conjunto: más alta = menos diverso. */
export function similitudMediaEntrePares(vectores: number[][]): number {
  const similitudes: number[] = [];
  for (let i = 0; i < vectores.length; i++) {
    for (let j = i + 1; j < vectores.length; j++) {
      similitudes.push(cosenoEntre(vectores[i] ?? [], vectores[j] ?? []));
    }
  }
  return media(similitudes);
}

/** Ejecuta `fn` varias veces y devuelve la latencia media en milisegundos. */
export async function latenciaMediaMs(fn: () => Promise<unknown>, repeticiones: number): Promise<number> {
  const tiempos: number[] = [];
  for (let i = 0; i < repeticiones; i++) {
    const inicio = performance.now();
    await fn();
    tiempos.push(performance.now() - inicio);
  }
  return media(tiempos);
}
