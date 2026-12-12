import "dotenv/config";
import { readFileSync } from "node:fs";
import pg from "pg";
import { corpus, textoIndexable, type Documento } from "./corpus.js";
import { embeber } from "./openai.js";

// Dimensión de la columna embedding en esquema.sql. Si cambias una, cambia la otra.
const DIMENSION = 1024;

// Guarda documentos en la tabla chunks. Si el id ya existe, lo actualiza
// (upsert), así que ejecutarlo dos veces no duplica filas.
export async function indexarDocumentos(
  cliente: pg.Client,
  documentos: Documento[],
): Promise<void> {
  const vectores = await embeber(documentos.map(textoIndexable));

  for (const [i, d] of documentos.entries()) {
    // Comprobamos la dimensión ANTES de insertar: así el error es claro.
    if (vectores[i].length !== DIMENSION) {
      throw new Error(
        `El modelo devuelve vectores de ${vectores[i].length} dimensiones y la columna espera ${DIMENSION}.`,
      );
    }

    await cliente.query(
      `INSERT INTO chunks (id, contenido, metadatos, embedding)
       VALUES ($1, $2, $3::jsonb, $4::vector)
       ON CONFLICT (id) DO UPDATE SET
         contenido = EXCLUDED.contenido,
         metadatos = EXCLUDED.metadatos,
         embedding = EXCLUDED.embedding`,
      [
        d.id,
        d.texto,
        JSON.stringify({ titulo: d.titulo, fuente: d.fuente, fecha: d.fecha }),
        JSON.stringify(vectores[i]), // el vector viaja como texto y Postgres lo convierte
      ],
    );
  }
}

async function main() {
  const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    const esquema = readFileSync(new URL("../esquema.sql", import.meta.url), "utf8");
    await cliente.query(esquema);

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
