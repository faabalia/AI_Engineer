// Demostración de la reparación. El borrador inicial está FORZADO a ser defectuoso (lleva un ';' al final,
// que la capa de forma rechaza); la reparación y la respuesta usan el LLM real.
// Sirve para la captura "rechazada en la primera validación y reparada en el siguiente intento",
// porque no se puede garantizar que el modelo se equivoque por sí solo.
// Uso: npm run demo:reparacion
import { answerFromRows } from "./answer.js";
import { closePool } from "./db.js";
import { answerQuestion } from "./pipeline.js";
import { repairSql } from "./repair.js";

const pregunta = "¿Cuántos pedidos hay en cada estado?";
const borradorDefectuoso = "SELECT estado, COUNT(*) AS pedidos FROM pedidos GROUP BY estado;";

try {
  console.log("Pregunta:", pregunta);
  console.log("Borrador FORZADO (defectuoso a propósito):", borradorDefectuoso, "\n");

  const r = await answerQuestion(pregunta, {
    draftSql: async () => ({ route: "sql", reason: "borrador forzado para la demo", sql: borradorDefectuoso }),
    repairSql,
    answerFromRows,
  });

  console.log("Resultado:", r.outcome, "| intentos:", r.attempts);
  for (const rej of r.rejections) {
    console.log(`\nRechazo en capa "${rej.layer}": ${rej.error}\n  SQL rechazado: ${rej.sql}`);
  }
  console.log("\nSQL reparado (final):\n" + r.sql);
  console.log("\nRespuesta:\n" + r.answer);
} finally {
  await closePool();
}
