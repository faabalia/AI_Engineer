import type pg from "pg";
import { splitByHeadings, type Section } from "./chunking.js";
import type { PlannedDocument } from "./plan.js";

export type StaleDocument = PlannedDocument & { chunks: Section[] };

// Compara los chunks que debería tener cada documento con los que hay
// guardados. Así se detectan los documentos nuevos o cambiados, y también los
// que se quedaron sin chunks o un cambio en la forma de trocear.
export async function findStaleDocuments(
  client: pg.ClientBase | pg.Pool,
  documents: PlannedDocument[],
): Promise<StaleDocument[]> {
  const { rows } = await client.query<{ canonical_id: string; section: string; chunk_text: string }>(
    "SELECT canonical_id, section, chunk_text FROM chunks ORDER BY id",
  );
  const stored = new Map<string, Section[]>();
  for (const { canonical_id, section, chunk_text } of rows) {
    if (!stored.has(canonical_id)) stored.set(canonical_id, []);
    stored.get(canonical_id)!.push({ section, text: chunk_text });
  }
  return documents
    .map((document) => ({ ...document, chunks: splitByHeadings(document.text) }))
    .filter((document) => JSON.stringify(document.chunks) !== JSON.stringify(stored.get(document.id) ?? []));
}

// Actualización quirúrgica: borra y regenera los chunks de UN documento. Debe
// llamarse dentro de una transacción.
export async function replaceChunks(client: pg.ClientBase, document: StaleDocument, vectors: number[][]) {
  await client.query("DELETE FROM chunks WHERE canonical_id = $1", [document.id]);
  for (const [i, chunk] of document.chunks.entries()) {
    await client.query(
      `INSERT INTO chunks (canonical_id, section, chunk_text, embedding, allowed_groups)
       VALUES ($1, $2, $3, $4::vector, $5)`,
      [document.id, chunk.section, chunk.text, JSON.stringify(vectors[i]), document.allowedGroups],
    );
  }
}

// Los permisos se copian del documento canónico sin recalcular embeddings.
export async function syncChunkPermissions(client: pg.ClientBase): Promise<number> {
  const { rowCount } = await client.query(
    `UPDATE chunks SET allowed_groups = d.allowed_groups
     FROM canonical_documents d
     WHERE d.id = chunks.canonical_id AND chunks.allowed_groups IS DISTINCT FROM d.allowed_groups`,
  );
  return rowCount ?? 0;
}
