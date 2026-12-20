// Capa 1: validación de forma. Determinista (regex), sin LLM y sin base de datos.
// Es la primera barrera, NO la única: el rol "lector" y la transacción READ ONLY
// son los que de verdad impiden escribir aunque una consulta llegara a pasar esta capa.

// Palabras que nunca deben aparecer. \b marca límite de palabra: "updated_at" no coincide con UPDATE.
const FORBIDDEN = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|COPY|PG_SLEEP)\b/i;

/** Devuelve el motivo del rechazo, o null si la forma es aceptable. */
export function validateShape(sql: string): string | null {
  const text = sql.trim();

  if (text === "") return "La consulta está vacía";

  // Solo lectura: tiene que empezar por SELECT o WITH (CTE).
  if (!/^(SELECT|WITH)\b/i.test(text)) {
    return "Solo se permiten consultas que empiecen por SELECT o WITH";
  }

  // Los comentarios pueden esconder trozos de la consulta.
  if (text.includes("--") || text.includes("/*") || text.includes("*/")) {
    return "No se permiten comentarios (-- ni /* */)";
  }

  // Una sola sentencia. Rechazamos cualquier ';', incluso al final, porque luego
  // envolvemos el SQL en SELECT * FROM (<sql>) y un ';' dentro rompería la consulta.
  if (text.includes(";")) {
    return "No se permite el carácter ';' (solo una sentencia, sin punto y coma)";
  }

  const forbidden = text.match(FORBIDDEN);
  if (forbidden) {
    return `Palabra no permitida: ${forbidden[1].toUpperCase()}`;
  }

  return null;
}
