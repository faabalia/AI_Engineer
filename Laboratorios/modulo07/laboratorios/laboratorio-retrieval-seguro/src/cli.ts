// Uso:
//   npm run search -- "pregunta" [grupos] [k]      p. ej. "sueldo" empleados 3
//   npm run permissions -- <id-documento> <grupos> p. ej. drive-bandas-salariales empleados
import { parseArgs } from "node:util";
import pg from "pg";
import { createEmbedderFromEnv } from "./embeddings.js";
import { createSearch, type Result } from "./search.js";

const [command, ...args] = parseArgs({ allowPositionals: true }).positionals;
process.loadEnvFile();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const search = createSearch(pool, createEmbedderFromEnv());

const print = (title: string, results: Result[]) => {
  console.log(`\n${title}`);
  if (results.length === 0) console.log("  (sin resultados)");
  results.forEach((r, i) => console.log(`  ${i + 1}. ${r.score.toFixed(3)}  ${r.canonicalId}  ·  ${r.section || "(ticket)"}`));
};

try {
  if (command === "search" && args[0]) {
    const [question, groups = "empleados", k = "3"] = args;
    console.log(`Pregunta: ${question}\nGrupos: ${groups}`);
    print("Búsqueda densa (distancia: menor es mejor)", await search.searchChunks(question, groups.split(","), Number(k)));
    print("Palabras clave (ts_rank: mayor es mejor)", await search.keywordSearch(question, groups.split(","), Number(k)));
  } else if (command === "permissions" && args[0] && args[1]) {
    await search.syncPermissions(args[0], args[1].split(","));
    console.log(`${args[0]} ahora es visible para: ${args[1]}`);
  } else {
    console.error('Uso: npm run search -- "pregunta" [grupos] [k]\n     npm run permissions -- <id> <grupos>');
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
