// Prueba manual del borrador: hace UNA llamada real al LLM y NO ejecuta el SQL.
// Uso: npm run probar:borrador -- "¿Cuánto facturamos en 2024?"
import { closePool } from "./db.js";
import { draftSql } from "./draft.js";
import { describeTables } from "./schema.js";

const pregunta = process.argv.slice(2).join(" ") || "¿Cuánto facturamos en el primer trimestre de 2025 por provincia, de mayor a menor?";

try {
  const esquema = await describeTables();
  console.log("Pregunta:", pregunta, "\n");
  const draft = await draftSql(pregunta, esquema);
  console.log(JSON.stringify(draft, null, 2));
} finally {
  await closePool();
}
