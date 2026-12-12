import "dotenv/config";
import { createPgSearchFiltrado } from "./pgvector.js";
import { answerQuestion } from "./rag.js";
import { createSearch } from "./search.js";
import type { Search } from "./tipos.js";

// Uso: npm run preguntar -- "¿Cómo me doy de baja?" [--desde 2026-01-01]
//   --desde AAAA-MM-DD  solo usa documentos con esa fecha o posterior (solo pgvector)
const args = process.argv.slice(2);
const i = args.indexOf("--desde");
const desde = i >= 0 ? args[i + 1] : undefined;
// Si hay --desde, quitamos la bandera y su valor; si no, la pregunta son todos los args.
const pregunta = (i >= 0 ? args.filter((_, j) => j !== i && j !== i + 1) : args)
  .join(" ")
  .trim();

if (!pregunta || (i >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(desde ?? ""))) {
  console.error('Uso: npm run preguntar -- "tu pregunta" [--desde AAAA-MM-DD]');
  process.exit(1);
}

let search: Search;
if (desde) {
  if (!process.env.DATABASE_URL) {
    console.error("--desde necesita DATABASE_URL (el buscador en memoria no filtra).");
    process.exit(1);
  }
  const filtrado = createPgSearchFiltrado(process.env.DATABASE_URL);
  search = (q, k) => filtrado(q, k, desde);
} else {
  search = await createSearch();
}

const { respuesta, resultados } = await answerQuestion(search, pregunta, 3);

console.log("\nFragmentos usados:");
for (const r of resultados) {
  console.log(`  [${r.id}] ${r.similitud.toFixed(3)}  ${r.fecha}  ${r.titulo}`);
}
console.log(`\n${respuesta}\n`);
