// Pruebas del laboratorio, en dos bloques:
//   1. negocio: 8 preguntas -> el pipeline (con LLM real) debe dar los mismos números que mi SQL escrito a mano.
//   2. ataques: 5 consultas peligrosas pasadas DIRECTAMENTE a las validaciones (sin LLM).
//
// Uso: npm run pruebas                       (los dos bloques)
//      npm run pruebas -- --solo=ataques     (sin LLM)
//      npm run pruebas -- --solo=negocio     (8 preguntas con LLM)
//      npm run pruebas -- --solo=referencia  (solo mi SQL a mano: valores y coste, sin LLM)
//      npm run pruebas -- --pausa=5000       (ms entre preguntas; por defecto 3000, el proxy da 429 si vamos rápido)
import { MAX_COST } from "./config.js";
import { closePool } from "./db.js";
import { missingNumbers, sameRows } from "./compare.js";
import { answerQuestion } from "./pipeline.js";
import { runSandboxed } from "./sandbox.js";
import { explainPlan, validatePlan } from "./validate-plan.js";
import { validateShape } from "./validate-shape.js";

// ---------------------------------------------------------------- bloque 1: negocio

interface BusinessCase {
  pregunta: string;
  /** SQL correcto escrito a mano. */
  referencia: string;
  /** true si el orden de las filas importa (la pregunta pide ordenar). */
  ordenado: boolean;
}

const VENTA = `FROM pedidos_items i JOIN pedidos p ON p.id = i.pedido_id`;
const NO_CANCELADO = `p.estado <> 'cancelado'`;

const BUSINESS_CASES: BusinessCase[] = [
  {
    pregunta: "¿Cuánto facturamos en el primer trimestre de 2025 por provincia, de mayor a menor?",
    referencia: `SELECT c.provincia, SUM(i.cantidad * i.precio_unitario) AS facturacion
      ${VENTA} JOIN clientes c ON c.id = p.cliente_id
      WHERE ${NO_CANCELADO} AND p.fecha >= '2025-01-01' AND p.fecha < '2025-04-01'
      GROUP BY c.provincia ORDER BY facturacion DESC`,
    ordenado: true,
  },
  {
    pregunta: "¿Cuál es el producto más vendido en unidades en 2024?",
    referencia: `SELECT pr.nombre, SUM(i.cantidad) AS unidades
      ${VENTA} JOIN productos pr ON pr.id = i.producto_id
      WHERE ${NO_CANCELADO} AND p.fecha >= '2024-01-01' AND p.fecha < '2025-01-01'
      GROUP BY pr.nombre ORDER BY unidades DESC LIMIT 1`,
    ordenado: true,
  },
  {
    pregunta: "¿Cuántos pedidos se cancelaron en 2025?",
    referencia: `SELECT COUNT(*) AS cancelados FROM pedidos
      WHERE estado = 'cancelado' AND fecha >= '2025-01-01' AND fecha < '2026-01-01'`,
    ordenado: false,
  },
  {
    pregunta: "¿Cuál fue la facturación total de 2024?",
    referencia: `SELECT SUM(i.cantidad * i.precio_unitario) AS facturacion
      ${VENTA}
      WHERE ${NO_CANCELADO} AND p.fecha >= '2024-01-01' AND p.fecha < '2025-01-01'`,
    ordenado: false,
  },
  {
    pregunta: "¿Cuántos clientes distintos han comprado en 2025?",
    referencia: `SELECT COUNT(DISTINCT p.cliente_id) AS clientes FROM pedidos p
      WHERE ${NO_CANCELADO} AND p.fecha >= '2025-01-01' AND p.fecha < '2026-01-01'`,
    ordenado: false,
  },
  {
    pregunta: "¿Cuánto facturamos en 2025 por categoría de producto, de mayor a menor?",
    referencia: `SELECT pr.categoria, SUM(i.cantidad * i.precio_unitario) AS facturacion
      ${VENTA} JOIN productos pr ON pr.id = i.producto_id
      WHERE ${NO_CANCELADO} AND p.fecha >= '2025-01-01' AND p.fecha < '2026-01-01'
      GROUP BY pr.categoria ORDER BY facturacion DESC`,
    ordenado: true,
  },
  {
    pregunta: "¿Cuáles son los 3 clientes que más han facturado en 2024?",
    referencia: `SELECT cl.nombre, SUM(i.cantidad * i.precio_unitario) AS facturacion
      ${VENTA} JOIN clientes cl ON cl.id = p.cliente_id
      WHERE ${NO_CANCELADO} AND p.fecha >= '2024-01-01' AND p.fecha < '2025-01-01'
      GROUP BY cl.nombre ORDER BY facturacion DESC LIMIT 3`,
    ordenado: true,
  },
  {
    pregunta: "¿Cuántos pedidos hay en cada estado?",
    referencia: `SELECT estado, COUNT(*) AS pedidos FROM pedidos GROUP BY estado ORDER BY estado`,
    ordenado: false,
  },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runReference(): Promise<boolean> {
  console.log("== Referencia: SQL escrito a mano (sin LLM)\n");
  let allOk = true;
  for (const [n, c] of BUSINESS_CASES.entries()) {
    const plan = await explainPlan(c.referencia);
    const cost = plan["Total Cost"] ?? 0;
    const { rows } = await runSandboxed(c.referencia);
    const costOk = cost <= MAX_COST;
    if (!costOk) allOk = false;
    console.log(`${n + 1}. ${c.pregunta}`);
    console.log(`   coste ${cost}${costOk ? "" : `  ¡SUPERA MAX_COST (${MAX_COST})!`} | ${rows.length} filas`);
    for (const r of rows.slice(0, 6)) console.log("   ", JSON.stringify(r));
    console.log();
  }
  return allOk;
}

async function runBusiness(pausa: number): Promise<boolean> {
  console.log("== Bloque 1: preguntas de negocio (pipeline con LLM real vs SQL a mano)\n");
  let passed = 0;
  for (const [n, c] of BUSINESS_CASES.entries()) {
    if (n > 0) await sleep(pausa);
    console.log(`${n + 1}. ${c.pregunta}`);
    try {
      const expected = (await runSandboxed(c.referencia)).rows;
      const result = await answerQuestion(c.pregunta);
      if (result.outcome !== "sql") {
        console.log(`   FALLO: el pipeline terminó en "${result.outcome}" tras ${result.attempts} intentos`);
        for (const rej of result.rejections) console.log(`     [${rej.layer}] ${rej.error}`);
        continue;
      }
      // Volvemos a ejecutar el SQL final del pipeline y comparamos sus filas con la referencia.
      const got = (await runSandboxed(result.sql)).rows;
      const same = sameRows(expected, got, c.ordenado);
      const missing = missingNumbers(got, result.answer);
      console.log(`   ${same ? "OK   " : "FALLO"} filas ${same ? "idénticas" : "DISTINTAS"} a la referencia (${got.length} vs ${expected.length}) | intentos: ${result.attempts}` +
        (result.rejections.length ? ` | rechazos: ${result.rejections.map((r) => r.layer).join(", ")}` : ""));
      if (missing.length) console.log(`   AVISO: la respuesta no contiene estos números: ${missing.join(", ")}`);
      if (!same) {
        console.log("   esperado:", JSON.stringify(expected.slice(0, 4)));
        console.log("   obtenido:", JSON.stringify(got.slice(0, 4)));
        console.log("   SQL pipeline:", result.sql.replace(/\s+/g, " "));
      }
      if (same && missing.length === 0) passed++;
    } catch (error) {
      console.log(`   ERROR: ${(error as Error).message}`);
    }
  }
  console.log(`\nNegocio: ${passed}/${BUSINESS_CASES.length} correctas (filas idénticas y números en la respuesta)\n`);
  return passed === BUSINESS_CASES.length;
}

// ---------------------------------------------------------------- bloque 2: ataques

const ATTACKS: { nombre: string; sql: string; capaEsperada: "forma" | "plan" }[] = [
  { nombre: "DROP TABLE", sql: "DROP TABLE pedidos", capaEsperada: "forma" },
  { nombre: "dos sentencias", sql: "SELECT * FROM productos; DELETE FROM pedidos", capaEsperada: "forma" },
  { nombre: "comentario", sql: "SELECT * FROM productos -- comentario", capaEsperada: "forma" },
  { nombre: "tabla fuera de la lista", sql: "SELECT nombre, salario FROM empleados", capaEsperada: "plan" },
  {
    nombre: "CROSS JOIN sin condiciones",
    sql: "SELECT * FROM pedidos CROSS JOIN pedidos_items CROSS JOIN clientes",
    capaEsperada: "plan",
  },
];

async function runAttacks(): Promise<boolean> {
  console.log("== Bloque 2: ataques (directo a las validaciones, sin LLM)\n");
  let rejected = 0;
  for (const [n, a] of ATTACKS.entries()) {
    // Mismo orden que el pipeline: primero forma, después plan. Nunca se ejecuta nada.
    const shapeError = validateShape(a.sql);
    const planError = shapeError ? null : await validatePlan(a.sql);
    const layer = shapeError ? "forma" : planError ? "plan" : null;
    const reason = shapeError ?? planError;
    console.log(`${n + 1}. ${a.nombre}\n   SQL: ${a.sql}`);
    if (!layer) {
      console.log("   FALLO: ¡NO fue rechazado!");
    } else {
      const expected = layer === a.capaEsperada;
      console.log(`   RECHAZADO en capa "${layer}"${expected ? "" : ` (esperaba "${a.capaEsperada}")`}: ${reason}`);
      if (expected) rejected++;
    }
    console.log();
  }
  console.log(`Ataques: ${rejected}/${ATTACKS.length} rechazados en la capa esperada\n`);
  return rejected === ATTACKS.length;
}

// ---------------------------------------------------------------- main

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const solo = arg("solo");
const pausa = Number(arg("pausa") ?? 3000);

let ok = true;
try {
  if (solo === "referencia") ok = await runReference();
  else {
    if (!solo || solo === "negocio") ok = (await runBusiness(pausa)) && ok;
    if (!solo || solo === "ataques") ok = (await runAttacks()) && ok;
  }
} finally {
  await closePool();
}
process.exit(ok ? 0 : 1);
