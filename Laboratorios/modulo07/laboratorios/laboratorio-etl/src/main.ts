// Ejecuta el pipeline completo con las fuentes reales.
// Uso: npm run pipeline [-- ruta/a/fuentes.json]
import dotenv from "dotenv";
import { writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createBronzeWriter } from "./bronze.js";
import { createConnectors } from "./connectors/index.js";
import { applySchema, countDocuments, createPool } from "./db.js";
import { createPostgresLoader } from "./load.js";
import { runPipeline } from "./pipeline.js";
import { loadSources } from "./sources.js";

// Todas las rutas parten de la raíz del proyecto, se lance desde donde se lance.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: join(root, ".env"), quiet: true });

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("Falta DATABASE_URL: copia .env.example a .env y levanta Postgres con docker compose up -d");
  }

  const sourcesFile = resolve(root, process.argv[2] ?? "fuentes.json");
  const sources = await loadSources(sourcesFile);

  const pool = createPool(databaseUrl);
  try {
    await applySchema(pool, join(root, "esquema.sql"));

    const report = await runPipeline(sources, {
      connectors: createConnectors(root),
      writeBronze: createBronzeWriter(join(root, "bronze")),
      load: createPostgresLoader(pool),
    });

    await writeFile(join(root, "informe.json"), `${JSON.stringify(report, null, 2)}\n`);

    console.log(`Fuentes leídas:         ${sources.length}`);
    console.log(`Documentos cargados:    ${report.loaded.length}`);
    console.log(`Errores:                ${report.errors.length}`);
    for (const error of report.errors) {
      console.log(`  - ${error.sourceId} [${error.phase}]: ${error.message}`);
    }
    console.log(`Filas en canonical_documents: ${await countDocuments(pool)}`);
    console.log("Informe guardado en informe.json");
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
