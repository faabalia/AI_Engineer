// Ejecuta el pipeline completo con una pregunta (llamadas reales al LLM).
// Uso: npm run preguntar -- "¿Cuánto facturamos en 2024?"
import { closePool } from "./db.js";
import { answerQuestion } from "./pipeline.js";

const pregunta = process.argv.slice(2).join(" ");
if (!pregunta) {
  console.error('Uso: npm run preguntar -- "tu pregunta"');
  process.exit(1);
}

try {
  const r = await answerQuestion(pregunta);
  console.log("Pregunta:", pregunta);
  console.log("Resultado:", r.outcome, "| intentos:", r.attempts);
  if (r.sql) console.log("\nSQL final:\n" + r.sql);
  for (const rej of r.rejections) {
    console.log(`\nRechazo en capa "${rej.layer}": ${rej.error}\n  SQL: ${rej.sql}`);
  }
  console.log("\nRespuesta:\n" + r.answer);
} finally {
  await closePool();
}
