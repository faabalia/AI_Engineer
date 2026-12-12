import "dotenv/config";
import pg from "pg";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    dbTestUrl: string | null;
  }
}

const NOMBRE_BD_TEST = "rag_test";

// Se ejecuta UNA vez antes de todos los tests. Crea la base de datos de pruebas
// (si no existe) en el mismo servidor que DATABASE_URL y la ofrece a los tests.
// Si no hay Postgres accesible, ofrece null y los tests de BD se saltan.
export default async function setup({ provide }: TestProject) {
  const base = process.env.DATABASE_URL;
  if (!base) {
    provide("dbTestUrl", null);
    return;
  }

  const admin = new pg.Client({ connectionString: base });
  try {
    await admin.connect();
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      NOMBRE_BD_TEST,
    ]);
    if (!rowCount) await admin.query(`CREATE DATABASE ${NOMBRE_BD_TEST}`);

    const url = new URL(base);
    url.pathname = `/${NOMBRE_BD_TEST}`;
    provide("dbTestUrl", url.toString());
  } catch (error) {
    console.warn(
      `\n[tests] No hay Postgres accesible; se saltan los tests de pgvector. (${(error as Error).message})\n`,
    );
    provide("dbTestUrl", null);
  } finally {
    await admin.end().catch(() => {});
  }
}
