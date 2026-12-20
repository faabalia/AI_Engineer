import { ALLOWED_TABLES } from "./config.js";
import { pool } from "./db.js";

interface ColumnRow {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
}

interface ForeignKeyRow {
  table_name: string;
  column_name: string;
  foreign_table: string;
  foreign_column: string;
}

/**
 * Lee de information_schema las columnas de las tablas permitidas y las devuelve como texto
 * para el prompt del LLM. Esta consulta la escribimos nosotros: el LLM no interviene.
 * Si falta alguna tabla de ALLOWED_TABLES, lanza un error claro.
 */
export async function describeTables(): Promise<string> {
  const columns = await pool.query<ColumnRow>(
    `SELECT table_name, column_name, data_type, is_nullable
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1)
      ORDER BY table_name, ordinal_position`,
    [ALLOWED_TABLES],
  );

  // Agrupamos por tabla y comprobamos que existen todas las permitidas.
  const byTable = new Map<string, ColumnRow[]>();
  for (const row of columns.rows) {
    byTable.set(row.table_name, [...(byTable.get(row.table_name) ?? []), row]);
  }
  const missing = ALLOWED_TABLES.filter((t) => !byTable.has(t));
  if (missing.length > 0) {
    throw new Error(
      `Faltan tablas en la base de datos: ${missing.join(", ")}. ¿Has cargado datos.sql?`,
    );
  }

  // Relaciones (claves foráneas) para que el LLM sepa por dónde hacer los JOIN.
  // Usamos pg_constraint y no information_schema.table_constraints porque esta vista solo muestra
  // las restricciones de tablas con algún permiso distinto de SELECT, y el lector solo tiene SELECT.
  // (Solo contempla claves foráneas de una columna, que es lo que tiene nuestro esquema.)
  const fks = await pool.query<ForeignKeyRow>(
    `SELECT src.relname AS table_name, a.attname AS column_name,
            dst.relname AS foreign_table, af.attname AS foreign_column
       FROM pg_constraint c
       JOIN pg_class src ON src.oid = c.conrelid
       JOIN pg_class dst ON dst.oid = c.confrelid
       JOIN pg_attribute a  ON a.attrelid  = c.conrelid  AND a.attnum  = c.conkey[1]
       JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = c.confkey[1]
      WHERE c.contype = 'f'
        AND c.connamespace = 'public'::regnamespace
        AND src.relname = ANY($1)
      ORDER BY src.relname, a.attname`,
    [ALLOWED_TABLES],
  );

  const lines: string[] = [];
  for (const table of ALLOWED_TABLES) {
    lines.push(`Tabla ${table}:`);
    for (const c of byTable.get(table)!) {
      lines.push(`  - ${c.column_name} ${c.data_type}${c.is_nullable === "NO" ? " NOT NULL" : ""}`);
    }
  }
  if (fks.rows.length > 0) {
    lines.push("Relaciones:");
    for (const fk of fks.rows) {
      lines.push(`  - ${fk.table_name}.${fk.column_name} -> ${fk.foreign_table}.${fk.foreign_column}`);
    }
  }
  return lines.join("\n");
}
