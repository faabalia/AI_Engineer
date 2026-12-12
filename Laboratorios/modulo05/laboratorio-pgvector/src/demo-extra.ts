import "dotenv/config";
import pg from "pg";
import { documentoExtra } from "./documento-extra.js";
import { indexarDocumentos } from "./indexar.js";
import { createSearch } from "./search.js";
import { answerQuestion } from "./rag.js";

const PREGUNTAS = [
  "¿Hay escalada?",
  "¿Cuánto cuesta alquilar zapatillas de escalada?",
];

async function preguntar(titulo: string) {
  console.log(`\n===== ${titulo} =====`);
  const search = await createSearch();
  for (const p of PREGUNTAS) {
    const { respuesta, resultados } = await answerQuestion(search, p, 3);
    console.log(`\n>> ${p}`);
    console.log(
      "chunks:",
      resultados.map((r) => `${r.id} (${r.similitud.toFixed(3)})`).join(", "),
    );
    console.log(respuesta);
  }
}

const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();

try {
  // Dejamos la base como al principio: solo borramos la fila del documento extra.
  await cliente.query("DELETE FROM chunks WHERE id = $1", [documentoExtra.id]);
  const antes = await cliente.query("SELECT count(*)::int AS n FROM chunks");
  console.log(`Filas antes: ${antes.rows[0].n}`);

  await preguntar("ANTES de indexar el documento extra");

  await indexarDocumentos(cliente, [documentoExtra]);
  const despues = await cliente.query("SELECT count(*)::int AS n FROM chunks");
  console.log(`\nIndexado "${documentoExtra.titulo}". Filas ahora: ${despues.rows[0].n}`);

  await preguntar("DESPUÉS de indexar el documento extra");
} finally {
  await cliente.end();
}
