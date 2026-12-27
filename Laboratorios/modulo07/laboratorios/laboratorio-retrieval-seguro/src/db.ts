import { readFile } from "node:fs/promises";
import pg from "pg";
import type { PlannedDocument } from "./plan.js";

export async function applySchema(client: pg.ClientBase | pg.Pool): Promise<void> {
  await client.query(await readFile(new URL("../esquema.sql", import.meta.url), "utf8"));
}

export async function inTransaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export type SaveResult = { inserted: string[]; updated: string[]; unchanged: string[]; deleted: string[] };

// Carga completa: la tabla queda igual que el plan. Lo que ya no está en las
// fuentes (o ahora es un duplicado) se borra.
export async function saveDocuments(client: pg.ClientBase, documents: PlannedDocument[]): Promise<SaveResult> {
  const deleted = await client.query<{ id: string }>(
    "DELETE FROM canonical_documents WHERE NOT (id = ANY($1::text[])) RETURNING id",
    [documents.map((d) => d.id)],
  );
  const result: SaveResult = { inserted: [], updated: [], unchanged: [], deleted: deleted.rows.map((r) => r.id) };

  for (const d of documents) {
    const values = [d.id, d.source, d.title, d.text, d.updatedAt, d.allowedGroups, d.fingerprint];
    // El WHERE evita reescribir filas idénticas: solo devuelve fila lo que cambia.
    const { rows } = await client.query<{ inserted: boolean }>(
      `INSERT INTO canonical_documents AS c (id, source, title, text, updated_at, allowed_groups, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         source = excluded.source, title = excluded.title, text = excluded.text,
         updated_at = excluded.updated_at, allowed_groups = excluded.allowed_groups,
         fingerprint = excluded.fingerprint
       WHERE (c.source, c.title, c.text, c.updated_at, c.allowed_groups, c.fingerprint)
         IS DISTINCT FROM (excluded.source, excluded.title, excluded.text,
           excluded.updated_at, excluded.allowed_groups, excluded.fingerprint)
       RETURNING (xmax = 0) AS inserted`,
      values,
    );
    const row = rows[0];
    result[!row ? "unchanged" : row.inserted ? "inserted" : "updated"].push(d.id);
  }
  return result;
}
