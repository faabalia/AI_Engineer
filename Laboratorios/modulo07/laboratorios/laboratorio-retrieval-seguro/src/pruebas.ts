// OJO: vacía las tablas y vuelve a pedir todos los embeddings.
import { writeFile } from "node:fs/promises";
import pg from "pg";
import { createEmbedderFromEnv } from "./embeddings.js";
import { runEvidence } from "./evidence.js";

process.loadEnvFile();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const markdown = await runEvidence(pool, createEmbedderFromEnv());
  await writeFile("resultados.md", markdown);
  console.log(markdown);
} finally {
  await pool.end();
}
