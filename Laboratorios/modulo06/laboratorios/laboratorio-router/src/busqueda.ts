import { getPool } from "./db.js";
import { embeber } from "./openai.js";
import { rrf } from "./rrf.js";
import type { Hit } from "./tipos.js";
import { Fase } from "./traza.js";

// En la traza solo guardamos id, título y score: los textos completos la llenarían de ruido.
export function resumenHits(hits: Hit[]) {
  return hits.map((h) => ({ id: h.id, titulo: h.titulo, score: Number(h.score.toFixed(4)) }));
}

// Búsqueda densa: el vector de la pregunta contra los vectores de los chunks.
// <=> es la distancia coseno (0 = idénticos); la similitud es 1 - distancia.
export async function denseSearch(pregunta: string, k: number, fase: Fase = Fase.nula()): Promise<Hit[]> {
  return fase.fase(
    "busqueda-densa",
    { pregunta, k },
    async (f) => {
      const [vector] = await embeber([pregunta], f);
      const { rows } = await getPool().query<Hit>(
        `SELECT id, titulo, texto, 1 - (embedding <=> $1::vector) AS score
         FROM chunks
         ORDER BY embedding <=> $1::vector
         LIMIT $2`,
        [JSON.stringify(vector), k],
      );
      return rows;
    },
    { salida: resumenHits },
  );
}

// Búsqueda por palabras clave con el índice GIN sobre tsv.
// plainto_tsquery une las palabras con AND (una pregunta larga casi nunca
// encuentra nada); cambiamos & por | para que baste con que coincida alguna.
// ts_rank puntúa por las palabras que coinciden, no por el significado.
export async function keywordSearch(pregunta: string, k: number, fase: Fase = Fase.nula()): Promise<Hit[]> {
  return fase.fase(
    "busqueda-palabras-clave",
    { pregunta, k },
    async () => {
      const { rows } = await getPool().query<Hit>(
        `SELECT id, titulo, texto, ts_rank(tsv, consulta) AS score
         FROM chunks,
              to_tsquery('spanish', replace(plainto_tsquery('spanish', $1)::text, '&', '|')) AS consulta
         WHERE tsv @@ consulta
         ORDER BY score DESC, id
         LIMIT $2`,
        [pregunta, k],
      );
      return rows;
    },
    { salida: resumenHits },
  );
}

// Fusiona varias listas con RRF registrando la fusión como fase.
export async function fusionar(listas: Hit[][], fase: Fase = Fase.nula()): Promise<Hit[]> {
  return fase.fase(
    "fusion-rrf",
    { listas: listas.map((l) => l.map((h) => h.id)) },
    async () => rrf(listas),
    { salida: resumenHits },
  );
}

// Densa + palabras clave, fusionadas con RRF.
export async function hybridSearch(pregunta: string, k: number, fase: Fase = Fase.nula()): Promise<Hit[]> {
  return fase.fase(
    "busqueda-hibrida",
    { pregunta, k },
    async (f) => {
      const [densa, palabras] = await Promise.all([
        denseSearch(pregunta, k, f),
        keywordSearch(pregunta, k, f),
      ]);
      return (await fusionar([densa, palabras], f)).slice(0, k);
    },
    { salida: resumenHits },
  );
}
