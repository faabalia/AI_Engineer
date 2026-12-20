// Capa 2: validación del plan. Le preguntamos a Postgres CÓMO ejecutaría la consulta
// (EXPLAIN) sin ejecutarla, y revisamos qué tablas toca y cuánto costaría.
import { ALLOWED_TABLES, MAX_COST } from "./config.js";
import { pool } from "./db.js";

// Un nodo del plan de Postgres. Solo tipamos los campos que usamos.
export interface PlanNode {
  "Node Type"?: string;
  "Relation Name"?: string;
  "Total Cost"?: number;
  Plans?: PlanNode[];
}

/**
 * Ejecuta EXPLAIN (FORMAT JSON) y devuelve el nodo raíz del plan.
 * Sin ANALYZE: ANALYZE ejecutaría la consulta de verdad. Va dentro de una transacción
 * READ ONLY que siempre termina en ROLLBACK, por si acaso.
 */
export async function explainPlan(sql: string): Promise<PlanNode> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const result = await client.query(`EXPLAIN (FORMAT JSON) ${sql}`);
    // pg ya convierte la columna json en objeto: [{ Plan: {...} }]
    return result.rows[0]["QUERY PLAN"][0].Plan as PlanNode;
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    client.release();
  }
}

/** Recorre el plan de forma recursiva y devuelve todas las tablas (pueden repetirse). */
export function collectRelations(node: PlanNode): string[] {
  const own = node["Relation Name"] ? [node["Relation Name"]] : [];
  const nested = (node.Plans ?? []).flatMap(collectRelations);
  return [...own, ...nested];
}

/** Devuelve el motivo del rechazo, o null si el plan es aceptable. */
export async function validatePlan(sql: string): Promise<string | null> {
  let plan: PlanNode;
  try {
    plan = await explainPlan(sql);
  } catch (error) {
    // Sintaxis incorrecta, columna inexistente o permiso denegado (p. ej. la tabla empleados).
    return `PostgreSQL rechazó la consulta al planificarla: ${(error as Error).message}`;
  }
  return checkPlan(plan);
}

/** Reglas de negocio sobre el plan. Separada para poder probarla sin base de datos. */
export function checkPlan(plan: PlanNode): string | null {
  const notAllowed = [...new Set(collectRelations(plan))].filter(
    (table) => !ALLOWED_TABLES.includes(table),
  );
  if (notAllowed.length > 0) {
    return `La consulta usa tablas no permitidas: ${notAllowed.join(", ")}`;
  }

  const cost = plan["Total Cost"] ?? 0;
  if (cost > MAX_COST) {
    return `Coste estimado demasiado alto: ${cost} (máximo ${MAX_COST})`;
  }

  return null;
}
