import type pg from "pg";
import type { Loader } from "./types.js";

// ON CONFLICT (id) DO UPDATE: si el id ya existe se actualiza la fila; si no, se inserta.
// Es lo que hace idempotente la carga: ejecutarla dos veces deja los mismos documentos.
// Un único INSERT es atómico en Postgres, así que no hace falta abrir una transacción explícita:
// o se escribe el documento entero o no se escribe nada.
const UPSERT = `
  INSERT INTO canonical_documents (id, source, title, text, updated_at, allowed_groups)
  VALUES ($1, $2, $3, $4, $5, $6)
  ON CONFLICT (id) DO UPDATE SET
    source         = EXCLUDED.source,
    title          = EXCLUDED.title,
    text           = EXCLUDED.text,
    updated_at     = EXCLUDED.updated_at,
    allowed_groups = EXCLUDED.allowed_groups,
    ingested_at    = now()
`;

export function createPostgresLoader(pool: pg.Pool): Loader {
  return async (doc) => {
    await pool.query(UPSERT, [doc.id, doc.source, doc.title, doc.text, doc.updatedAt, doc.allowedGroups]);
  };
}
