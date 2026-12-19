import "dotenv/config";
import { cerrarPool } from "./db.js";
import { answerQuestion } from "./pipeline.js";
import { volcarTrazas } from "./traza.js";

// Uso: npm run router -- "¿precio de la BK-225?"
const [pregunta] = process.argv.slice(2);

if (!pregunta) {
  console.error('Uso: npm run router -- "<pregunta>"');
  process.exit(1);
}

try {
  const r = await answerQuestion(pregunta);
  console.log(`\n${r.respuesta}\n`);
  console.log(`Ruta: ${r.ruta}${r.fallback ? " (RESERVA: falló el clasificador)" : ""}`);
  console.log(`Razón: ${r.razon}`);
  console.log(r.buscado ? `Chunks usados: ${r.ids.join(", ")}` : "Sin búsqueda: no se consultó la base de datos ni los embeddings");
  const t = r.tokens;
  console.log(
    `Tokens: clasificador ${t.clasificador} · reescritura ${t.reescritura} · búsqueda ${t.busqueda} · re-ranking ${t.reranking} · generación ${t.generacion} · total ${t.total}`,
  );
  console.log(`Latencia: ${r.latenciaMs} ms · session_id: ${r.sessionId}`);
} finally {
  await volcarTrazas();
  await cerrarPool();
}
