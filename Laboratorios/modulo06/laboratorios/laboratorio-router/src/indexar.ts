import "dotenv/config";
import { readFileSync } from "node:fs";
import pg from "pg";
import { corpus, textoIndexable, type Documento } from "./corpus.js";
import { embeber } from "./openai.js";
import { Fase } from "./traza.js";

// Dimensión de la columna embedding en esquema.sql. Si cambias una, cambia la otra.
const DIMENSION = 1024;

// Guarda documentos en chunks. Si el id ya existe lo actualiza (upsert), así que
// ejecutarlo dos veces no duplica filas. La columna tsv la rellena Postgres sola.
export async function indexarDocumentos(
  cliente: pg.Client,
  documentos: Documento[],
  fase: Fase = Fase.nula(),
): Promise<void> {
  const vectores = await embeber(documentos.map(textoIndexable), fase);

  for (const [i, d] of documentos.entries()) {
    if (vectores[i].length !== DIMENSION) {
      throw new Error(
        `El modelo devuelve vectores de ${vectores[i].length} dimensiones y la columna espera ${DIMENSION}.`,
      );
    }

    await cliente.query(
      `INSERT INTO chunks (id, titulo, fecha, texto, embedding)
       VALUES ($1, $2, $3, $4, $5::vector)
       ON CONFLICT (id) DO UPDATE SET
         titulo = EXCLUDED.titulo,
         fecha = EXCLUDED.fecha,
         texto = EXCLUDED.texto,
         embedding = EXCLUDED.embedding`,
      [d.id, d.titulo, d.fecha, d.texto, JSON.stringify(vectores[i])],
    );
  }
}

async function main() {
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    await cliente.query(readFileSync(new URL("../esquema.sql", import.meta.url), "utf8"));
    await indexarDocumentos(cliente, corpus);
    const { rows } = await cliente.query("SELECT count(*)::int AS n FROM chunks");
    console.log(`Indexados ${corpus.length} documentos. Filas en chunks: ${rows[0].n}`);
  } finally {
    await cliente.end();
  }
}

// Solo ejecuta main() cuando se lanza este archivo directamente, no al importarlo.
if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
