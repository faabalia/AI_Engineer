import "dotenv/config";
import { randomBytes } from "node:crypto";
import { cp, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBronzeWriter } from "./bronze.js";
import { createConnectors } from "./connectors/index.js";
import { applySchema, countDocuments, createPool } from "./db.js";
import { createPostgresLoader } from "./load.js";
import { runPipeline } from "./pipeline.js";
import { loadSources } from "./sources.js";

// Pipeline completo con las fuentes reales, contra Postgres, en un esquema temporal.
// Las fuentes se copian a una carpeta temporal para poder renombrar ficheros sin tocar las originales.
const schema = `etl_test_${randomBytes(4).toString("hex")}`;
const TRAP_ID = "pdf-calendario-vacunacion";
let admin: pg.Pool;
let pool: pg.Pool;
let workDir: string;

async function run(sourcesFile = "fuentes.json") {
  const sources = await loadSources(join(workDir, sourcesFile));
  return runPipeline(sources, {
    connectors: createConnectors(workDir),
    writeBronze: createBronzeWriter(join(workDir, "bronze")),
    load: createPostgresLoader(pool),
  });
}

beforeAll(async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en .env (y docker compose up -d)");
  admin = createPool(url);
  await admin.query(`CREATE SCHEMA ${schema}`);
  pool = createPool(url, { searchPath: schema });
  await applySchema(pool);

  workDir = await mkdtemp(join(tmpdir(), "etl-e2e-"));
  await cp("fuentes", join(workDir, "fuentes"), { recursive: true });
  await cp("fuentes.json", join(workDir, "fuentes.json"));
});

afterAll(async () => {
  await pool?.end();
  await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin?.end();
  if (workDir) await rm(workDir, { recursive: true, force: true });
});

// Los tests de este bloque van en orden y comparten estado: son los tres escenarios del enunciado.
describe("pipeline completo con las fuentes reales", () => {
  it("prueba 1 · primera ejecución: carga 11 documentos y falla solo la trampa", async () => {
    const report = await run();
    expect(report.loaded).toHaveLength(11);
    expect(report.errors).toHaveLength(1);
    expect(await countDocuments(pool)).toBe(11);
  });

  it("prueba 2 · el fichero trampa falla en transform y las demás fuentes se cargan", async () => {
    const report = await run();
    expect(report.errors).toEqual([
      {
        sourceId: TRAP_ID,
        phase: "transform",
        message: expect.stringContaining('no empieza por "%PDF-"'),
      },
    ]);
    const ids = report.loaded.map((d) => d.id);
    expect(ids).not.toContain(TRAP_ID);
    expect(ids).toContain("pdf-politica-privacidad");
    expect(ids).toContain("web-vacunacion-cachorros");
    expect(ids).toContain("ticket-TK-1005");
  });

  it("la copia en bruto de la trampa quedó en bronce aunque transform falló", async () => {
    expect(await readdir(join(workDir, "bronze", TRAP_ID))).not.toHaveLength(0);
  });

  it("prueba 1 · segunda ejecución: siguen siendo 11 documentos (idempotente)", async () => {
    await run();
    await run();
    expect(await countDocuments(pool)).toBe(11);
  });

  it("bronce acumula una copia por ejecución, plata no crece", async () => {
    expect((await readdir(join(workDir, "bronze", "pdf-manual-urgencias"))).length).toBeGreaterThanOrEqual(2);
  });

  it("prueba 3 · renombrar un PDF y su ruta en fuentes.json no crea un documento nuevo", async () => {
    const before = await pool.query("SELECT id FROM canonical_documents ORDER BY id");

    await rename(join(workDir, "fuentes/pdf/manual-urgencias.pdf"), join(workDir, "fuentes/pdf/urgencias-v2.pdf"));
    const file = join(workDir, "fuentes.json");
    await writeFile(file, (await readFile(file, "utf-8")).replace("fuentes/pdf/manual-urgencias.pdf", "fuentes/pdf/urgencias-v2.pdf"));

    const report = await run();
    expect(report.loaded.map((d) => d.id)).toContain("pdf-manual-urgencias");
    const after = await pool.query("SELECT id FROM canonical_documents ORDER BY id");
    expect(after.rows).toEqual(before.rows);
    expect(after.rowCount).toBe(11);
    const renamed = await pool.query("SELECT source FROM canonical_documents WHERE id = 'pdf-manual-urgencias'");
    expect(renamed.rows[0].source).toBe("fuentes/pdf/urgencias-v2.pdf");
  });

  it("los permisos de la fuente llegan a la base: retribución solo para directivos", async () => {
    const { rows } = await pool.query("SELECT allowed_groups FROM canonical_documents WHERE id = 'pdf-retribucion-guardias'");
    expect(rows[0].allowed_groups).toEqual(["directivos"]);
  });

  it("ningún ticket guardado en la base contiene teléfonos ni nombres de clientes", async () => {
    const { rows } = await pool.query("SELECT text FROM canonical_documents WHERE id LIKE 'ticket-%'");
    expect(rows).toHaveLength(5);
    for (const { text } of rows as { text: string }[]) {
      expect(text).not.toMatch(/Marta|Jorge|Lucía|Andrés|Carmen|Ibáñez|Salas|Ferrer|Pons|Ortuño/);
      expect(text.replace(/[\s.\-+]/g, "")).not.toMatch(/\d{9}/);
    }
  });
});
