import { completeStructured } from "./llm.js";

export interface Draft {
  route: "sql" | "documents";
  reason: string;
  sql: string;
}

// Reglas de negocio: el LLM no puede saberlas, así que se las damos nosotros.
// Las reutilizará también la reparación.
export const BUSINESS_RULES = `
- La facturación (ingresos, ventas en euros) es la suma de cantidad * precio_unitario de pedidos_items.
- La facturación EXCLUYE los pedidos cancelados (pedidos.estado = 'cancelado').
- Las unidades vendidas también excluyen los pedidos cancelados.
- Los estados posibles de un pedido son: pagado, enviado, cancelado.
- Para el importe de una venta usa pedidos_items.precio_unitario (el precio al vender), no productos.precio.
- Los trimestres son: T1 = enero-marzo, T2 = abril-junio, T3 = julio-septiembre, T4 = octubre-diciembre.
`.trim();

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    route: { type: "string", enum: ["sql", "documents"] },
    reason: { type: "string" },
    sql: { type: "string" },
  },
  required: ["route", "reason", "sql"],
  additionalProperties: false,
};

export function buildDraftSystemPrompt(esquema: string, today: string): string {
  return `Eres un traductor de lenguaje natural a SQL para PostgreSQL.

Fecha de hoy: ${today}

Esquema de la base de datos (solo puedes usar estas tablas y columnas):
${esquema}

Reglas de negocio:
${BUSINESS_RULES}

Decide primero la ruta:
- "sql": la pregunta se responde con números o datos de las tablas anteriores (ventas, pedidos, clientes, productos).
- "documents": la pregunta trata de políticas, normas, procedimientos, condiciones u otra información que no está en las tablas (devoluciones, garantías, plazos de envío...). En ese caso deja "sql" como cadena vacía.

Reglas para el SQL:
- Una única sentencia SELECT (o WITH ... SELECT), sin punto y coma final.
- Sin comentarios (ni -- ni /* */).
- Solo las tablas y columnas del esquema. Nunca otras tablas.
- Pon alias claros en las columnas calculadas (por ejemplo facturacion, unidades).
- Para fechas usa rangos (fecha >= '2025-01-01' AND fecha < '2025-04-01'); interpreta "este año", "el año pasado", etc. con la fecha de hoy.
- En "reason" explica en una frase por qué eliges esa ruta.`;
}

/**
 * Pide al LLM un borrador { route, reason, sql } con salida estructurada.
 * El LLM solo propone texto: ninguna parte de este SQL se ejecuta aquí.
 */
export async function draftSql(pregunta: string, esquema: string): Promise<Draft> {
  const today = new Date().toISOString().slice(0, 10);
  const draft = await completeStructured<Draft>(
    buildDraftSystemPrompt(esquema, today),
    pregunta,
    "draft",
    DRAFT_SCHEMA,
  );
  if (draft.route !== "sql" && draft.route !== "documents") {
    throw new Error(`Ruta no válida devuelta por el modelo: ${String(draft.route)}`);
  }
  return draft;
}
