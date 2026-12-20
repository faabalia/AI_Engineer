import "dotenv/config";

// Lista blanca: las únicas tablas que el LLM puede consultar.
// "empleados" existe en la base de datos pero NO está aquí a propósito.
export const ALLOWED_TABLES = ["productos", "clientes", "pedidos", "pedidos_items"];

// Máximo de filas que devolvemos al usuario (la consulta pide MAX_ROWS + 1 para saber si se truncó).
export const MAX_ROWS = 500;

// Coste máximo estimado por el planificador de Postgres (Total Cost del EXPLAIN).
// Calibrado: las consultas legítimas de ejemplo cuestan entre 2 y 35; un CROSS JOIN de
// pedidos, pedidos_items y clientes cuesta ~212.000. Se reconfirmará con las 8 preguntas de prueba.
export const MAX_COST = 1000;

// Reintentos de reparación del SQL antes de rendirse.
export const MAX_REPAIRS = 2;

// Tiempo máximo de ejecución de una consulta en el sandbox.
export const STATEMENT_TIMEOUT = "3s";

export const MODEL = process.env.MODELO ?? "fast";

/** Lee una variable de entorno obligatoria y falla con un mensaje claro si falta. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}. Revisa tu .env`);
  return value;
}
