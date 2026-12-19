import pg from "pg";

let pool: pg.Pool | undefined;

// Pool creado la primera vez que se usa, leyendo DATABASE_URL en ese momento.
export function getPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, allowExitOnIdle: true });
  return pool;
}

export async function cerrarPool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
