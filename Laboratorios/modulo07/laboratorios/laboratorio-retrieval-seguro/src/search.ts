import type pg from "pg";
import { inTransaction } from "./db.js";
import type { Embed } from "./embeddings.js";
import { assertValidGroups } from "./groups.js";

export type Result = {
  canonicalId: string;
  section: string;
  text: string;
  score: number; // densa: distancia (menor es mejor); palabras: ts_rank (mayor es mejor)
};

const COLUMNS = `canonical_id AS "canonicalId", section, chunk_text AS text`;

// En las dos búsquedas el filtro `allowed_groups && grupos` va DENTRO de la
// query: se filtra antes del LIMIT, y lo restringido no sale de la base de datos.
export function createSearch(pool: pg.Pool, embed: Embed) {
  return {
    async searchChunks(question: string, userGroups: string[], k: number): Promise<Result[]> {
      const [vector] = await embed([question]);
      const { rows } = await pool.query<Result>(
        `SELECT ${COLUMNS}, embedding <=> $1::vector AS score
         FROM chunks
         WHERE allowed_groups && $2::text[]
         ORDER BY embedding <=> $1::vector, id
         LIMIT $3`,
        [JSON.stringify(vector), userGroups, k],
      );
      return rows;
    },

    async keywordSearch(question: string, userGroups: string[], k: number): Promise<Result[]> {
      // plainto_tsquery recorta las palabras a su raíz y las une con & (todas);
      // se cambia por | (alguna). El resultado se convierte con ::tsquery y no
      // con to_tsquery, que volvería a recortar las raíces y perdería palabras.
      const { rows } = await pool.query<Result>(
        `WITH q AS (
           SELECT replace(plainto_tsquery('spanish', $1)::text, '&', '|')::tsquery AS query
         )
         SELECT ${COLUMNS}, ts_rank(tsv, q.query) AS score
         FROM chunks, q
         WHERE tsv @@ q.query AND allowed_groups && $2::text[]
         ORDER BY ts_rank(tsv, q.query) DESC, id
         LIMIT $3`,
        [question, userGroups, k],
      );
      return rows;
    },

    // El documento y sus chunks cambian juntos. La siguiente ingesta vuelve a
    // poner los permisos de fuentes.json, que es el origen de la verdad.
    async syncPermissions(canonicalId: string, allowedGroups: string[]): Promise<void> {
      assertValidGroups(allowedGroups, canonicalId);
      await inTransaction(pool, async (client) => {
        const { rowCount } = await client.query(
          "UPDATE canonical_documents SET allowed_groups = $2 WHERE id = $1",
          [canonicalId, allowedGroups],
        );
        if (!rowCount) throw new Error(`No existe el documento "${canonicalId}"`);
        await client.query("UPDATE chunks SET allowed_groups = $2 WHERE canonical_id = $1", [
          canonicalId,
          allowedGroups,
        ]);
      });
    },
  };
}
