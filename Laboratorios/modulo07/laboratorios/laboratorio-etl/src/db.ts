import { readFile } from "node:fs/promises";
import pg from "pg";
import type { CanonicalDocument } from "./types.js";

/**
 * Crea el pool de conexiones. `searchPath` hace que las tablas sin esquema ("canonical_documents")
 * se resuelvan en ese esquema: los tests de integración lo usan para no tocar los datos reales.
 */
export function createPool(databaseUrl: string, options: { searchPath?: string } = {}): pg.Pool {
  return new pg.Pool({
    connectionString: databaseUrl,
    ...(options.searchPath ? { options: `-c search_path=${options.searchPath}` } : {}),
  });
}

/** Ejecuta esquema.sql. Es idempotente porque usa CREATE TABLE IF NOT EXISTS. */
export async function applySchema(pool: pg.Pool, schemaPath = "esquema.sql"): Promise<void> {
  await pool.query(await readFile(schemaPath, "utf-8"));
}

export async function countDocuments(pool: pg.Pool): Promise<number> {
  const { rows } = await pool.query<{ count: string }>("SELECT count(*) FROM canonical_documents");
  return Number(rows[0]?.count ?? 0); // Postgres devuelve count como texto (bigint).
}

/** Lee un documento canónico de la base (undefined si no existe). */
export async function getDocument(pool: pg.Pool, id: string): Promise<CanonicalDocument | undefined> {
  const { rows } = await pool.query(
    "SELECT id, source, title, text, updated_at, allowed_groups FROM canonical_documents WHERE id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return undefined;
  return {
    id: row.id,
    source: row.source,
    title: row.title,
    text: row.text,
    updatedAt: row.updated_at,
    allowedGroups: row.allowed_groups,
  };
}
