import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type pg from "pg";
import { findStaleDocuments, replaceChunks, syncChunkPermissions } from "./chunks.js";
import { applySchema, inTransaction, saveDocuments } from "./db.js";
import type { Embed } from "./embeddings.js";
import { planIngest } from "./plan.js";
import { readSource, validateSources, type Source } from "./sources.js";

// Si una fuente falla, la ingesta se detiene sin tocar la base de datos: con
// una copia sin leer, los permisos de los duplicados podrían quedar abiertos.
export async function runIngest(pool: pg.Pool, embed: Embed, baseDir = ".") {
  const sources = validateSources(JSON.parse(await readFile(join(baseDir, "fuentes.json"), "utf8")) as Source[]);

  const bronzeDir = join(baseDir, "bronze");
  await mkdir(bronzeDir, { recursive: true });
  const documents = [];
  for (const source of sources) {
    const { document, bronze } = await readSource(source, baseDir);
    await writeFile(join(bronzeDir, bronze.fileName), bronze.content);
    documents.push(document);
  }

  const plan = planIngest(documents);
  await applySchema(pool);

  // Los embeddings se piden ANTES de abrir la transacción: no se deja la base
  // de datos esperando a la red, y si la API falla no se ha escrito nada.
  const stale = await findStaleDocuments(pool, plan.documents);
  const vectors = await embed(stale.flatMap((document) => document.chunks.map((chunk) => chunk.text)));

  // Documentos y chunks cambian juntos o no cambia ninguno.
  const { saved, permissionsSynced, totalChunks } = await inTransaction(pool, async (client) => {
    const saved = await saveDocuments(client, plan.documents);
    let offset = 0;
    for (const document of stale) {
      await replaceChunks(client, document, vectors.slice(offset, (offset += document.chunks.length)));
    }
    const permissionsSynced = await syncChunkPermissions(client);
    const { rows } = await client.query<{ n: number }>("SELECT count(*)::int AS n FROM chunks");
    return { saved, permissionsSynced, totalChunks: rows[0]!.n };
  });

  return {
    documents: { total: plan.documents.length, ...saved },
    chunks: {
      total: totalChunks,
      embeddingsGenerated: vectors.length,
      regeneratedDocuments: stale.map((document) => document.id),
      permissionsSynced,
    },
    ignoredDuplicates: plan.ignored,
    nearDuplicates: plan.nearDuplicates,
  };
}
