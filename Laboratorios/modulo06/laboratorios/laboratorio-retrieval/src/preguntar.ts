import "dotenv/config";
import { cerrarPool } from "./db.js";
import { answerQuestion, MODOS, type Modo } from "./rag.js";
import { volcarTrazas } from "./traza.js";

// Uso: npm run preguntar -- "¿precio de la BK-225?" [dense|rewrite|multiquery|hybrid]
const [pregunta, modo = "hybrid"] = process.argv.slice(2);

if (!pregunta || !MODOS.includes(modo as Modo)) {
  console.error(`Uso: npm run preguntar -- "<pregunta>" [${MODOS.join("|")}]`);
  process.exit(1);
}

try {
  const r = await answerQuestion(pregunta, modo as Modo);
  console.log(`\n${r.respuesta}\n`);
  console.log(`Modo: ${r.modo} · top-3: ${r.hits.map((h) => h.id).join(", ")} · ${r.tokens} tokens · ${r.latenciaMs} ms`);
  if (r.detalle.preguntaReescrita) console.log(`Reescrita: ${r.detalle.preguntaReescrita}`);
  if (r.detalle.variantes) console.log(`Variantes: ${r.detalle.variantes.join(" | ")}`);
  console.log(`session_id: ${r.sessionId}`);
} finally {
  await volcarTrazas();
  await cerrarPool();
}
