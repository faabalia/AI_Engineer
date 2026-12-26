// Exporta a ejemplos/ un documento canónico de cada tipo, tal como está guardado en Postgres.
// Uso: npm run exportar   (después de haber ejecutado npm run pipeline)
import dotenv from "dotenv";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPool, getDocument } from "../src/db.js";
import { renderCanonicalMarkdown } from "../src/export.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: join(root, ".env"), quiet: true });

// Un documento de cada tipo de fuente.
const EXAMPLE_IDS = ["pdf-manual-urgencias", "web-vacunacion-cachorros", "ticket-TK-1003"];

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("Falta DATABASE_URL en .env");

const pool = createPool(databaseUrl);
try {
  const outDir = join(root, "ejemplos");
  await mkdir(outDir, { recursive: true });
  for (const id of EXAMPLE_IDS) {
    const doc = await getDocument(pool, id);
    if (!doc) throw new Error(`El documento ${id} no está en la base: ejecuta antes npm run pipeline`);
    await writeFile(join(outDir, `${id}.md`), renderCanonicalMarkdown(doc));
    console.log(`ejemplos/${id}.md`);
  }
} finally {
  await pool.end();
}
