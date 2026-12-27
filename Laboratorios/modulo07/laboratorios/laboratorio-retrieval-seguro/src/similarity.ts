import { normalizeText } from "./normalize.js";

export const SHINGLE_SIZE = 5;
export const NEAR_DUPLICATE_THRESHOLD = 0.9;

// Todas las ventanas de k palabras seguidas. La puntuación va pegada a la
// palabra, así que cambiar una coma también cambia sus shingles.
export function shingles(text: string, k: number): Set<string> {
  const words = normalizeText(text).split(/\s+/).filter(Boolean);
  // Un texto más corto que k es un único shingle; uno vacío no tiene ninguno.
  const windows = words.length === 0 ? 0 : Math.max(words.length - k + 1, 1);
  return new Set(Array.from({ length: windows }, (_, i) => words.slice(i, i + k).join(" ")));
}

// Shingles en común dividido entre shingles distintos en total (de 0 a 1).
export function jaccard(a: Set<string>, b: Set<string>): number {
  let common = 0;
  for (const item of a) if (b.has(item)) common++;
  const total = a.size + b.size - common;
  return total === 0 ? 0 : common / total;
}

export type NearDuplicate = { a: string; b: string; similarity: number };

// Compara cada documento con los siguientes, una sola vez por par.
export function findNearDuplicates(
  documents: { id: string; text: string }[],
  k = SHINGLE_SIZE,
  threshold = NEAR_DUPLICATE_THRESHOLD,
): NearDuplicate[] {
  const sets = documents.map(({ id, text }) => ({ id, set: shingles(text, k) }));
  return sets.flatMap((first, i) =>
    sets
      .slice(i + 1)
      .map((second) => ({ a: first.id, b: second.id, similarity: jaccard(first.set, second.set) }))
      .filter((pair) => pair.similarity >= threshold),
  );
}
