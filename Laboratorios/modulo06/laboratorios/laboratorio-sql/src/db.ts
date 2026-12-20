import pg from "pg";
import { requireEnv } from "./config.js";

// El pipeline SOLO usa DATABASE_URL (usuario "lector").
// ADMIN_DATABASE_URL queda reservada para cargar datos.sql y no se importa en ningún sitio del código.
export const pool = new pg.Pool({ connectionString: requireEnv("DATABASE_URL") });

export async function closePool(): Promise<void> {
  await pool.end();
}
