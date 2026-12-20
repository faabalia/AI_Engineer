// Capa 3: ejecución en sandbox. Aquí la consulta, ya validada, se ejecuta de verdad,
// pero encerrada: transacción de solo lectura, límite de tiempo, límite de filas y ROLLBACK siempre.
import { MAX_ROWS, STATEMENT_TIMEOUT } from "./config.js";
import { pool } from "./db.js";

export interface SandboxResult {
  rows: Record<string, unknown>[];
  truncated: boolean;
}

/**
 * Ejecuta el SQL en un sandbox. Si falla (timeout, error de Postgres...) lanza el error;
 * el pipeline lo tratará como un rechazo de esta capa.
 */
export async function runSandboxed(sql: string): Promise<SandboxResult> {
  const client = await pool.connect();
  try {
    // Solo lectura: Postgres rechaza cualquier escritura dentro de esta transacción,
    // incluso aunque el rol tuviera permisos.
    await client.query("BEGIN READ ONLY");
    // SET LOCAL solo vale hasta el final de esta transacción.
    await client.query(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT}'`);

    // Pedimos una fila de más: si vuelve, sabemos que había más de MAX_ROWS (resultado truncado).
    const result = await client.query(
      `SELECT * FROM (${sql}) AS sandbox LIMIT ${MAX_ROWS + 1}`,
    );

    const truncated = result.rows.length > MAX_ROWS;
    return { rows: truncated ? result.rows.slice(0, MAX_ROWS) : result.rows, truncated };
  } finally {
    // ROLLBACK siempre, vaya bien o mal: no dejamos nada confirmado ni la conexión a medias.
    await client.query("ROLLBACK").catch(() => {});
    client.release();
  }
}
