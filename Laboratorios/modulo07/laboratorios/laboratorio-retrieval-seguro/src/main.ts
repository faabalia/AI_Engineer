import { writeFile } from "node:fs/promises";
import pg from "pg";
import { createEmbedderFromEnv } from "./embeddings.js";
import { runIngest } from "./ingest.js";

process.loadEnvFile();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const report = await runIngest(pool, createEmbedderFromEnv());
  await writeFile("informe.json", JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} finally {
  await pool.end();
}
