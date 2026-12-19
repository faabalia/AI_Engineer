import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { cerrarPool } from "./db.js";
import { RUTA_MAS_CARA, RUTAS, type Ruta } from "./estrategias.js";
import { acierto, ahorro, costePorRuta, matrizConfusion, totales, type Fila } from "./metricas.js";
import { answerQuestion } from "./pipeline.js";
import { volcarTrazas } from "./traza.js";

interface PreguntaPrueba {
  id: number;
  pregunta: string;
  ruta_esperada: Ruta;
  docs_esperados: number[];
  frontera: boolean;
}

const preguntas: PreguntaPrueba[] = JSON.parse(
  readFileSync(new URL("../preguntas_router.json", import.meta.url), "utf8"),
);

// Todas las trazas de esta evaluación comparten sesión en Langfuse.
const sessionId = `evaluacion-router-${new Date().toISOString()}-${randomUUID().slice(0, 8)}`;

// Pasa las 15 preguntas por el pipeline. Con `forzarRuta` se salta el router.
async function ejecutar(forzarRuta?: Ruta): Promise<Fila[]> {
  const filas: Fila[] = [];
  for (const p of preguntas) {
    const base = { id: p.id, pregunta: p.pregunta, esperada: p.ruta_esperada };
    try {
      const r = await answerQuestion(p.pregunta, { sessionId, forzarRuta });
      filas.push({
        ...base,
        elegida: r.ruta,
        razon: r.razon,
        fallback: r.fallback,
        tokens: r.tokens.total,
        tokensRerank: r.tokens.reranking,
        latenciaMs: r.latenciaMs,
      });
    } catch (error) {
      filas.push({ ...base, elegida: null, razon: "", fallback: false, tokens: 0, tokensRerank: 0, latenciaMs: 0, error: String(error) });
    }
    const f = filas[filas.length - 1];
    const marca = forzarRuta ? "·" : f.elegida === f.esperada ? "✅" : "❌";
    console.log(
      `${forzarRuta ? "[sin router]" : "[router]    "} P${String(p.id).padStart(2)} esperada ${p.ruta_esperada.padEnd(14)} elegida ${(f.elegida ?? "ERROR").padEnd(14)} ${marca} ${f.tokens} tokens${f.error ? ` ${f.error}` : ""}`,
    );
  }
  return filas;
}

const celda = (n: number): string => (n === 0 ? "·" : String(n));
const esc = (s: string): string => s.replaceAll("|", "\\|").replaceAll("\n", " ");

console.log("== Con router ==");
const conRouter = await ejecutar();
console.log(`\n== Sin router: las ${preguntas.length} preguntas por la ruta más cara (${RUTA_MAS_CARA}) ==`);
const sinRouter = await ejecutar(RUTA_MAS_CARA);

const a = acierto(conRouter);
const matriz = matrizConfusion(conRouter);
const costes = costePorRuta(conRouter);
const tCon = totales(conRouter);
const tSin = totales(sinRouter);
const fallos = conRouter.filter((f) => f.fallback).length;

const tablaMatriz = [
  `| esperada \\ elegida | ${[...RUTAS, "error"].join(" | ")} |`,
  `|---|${[...RUTAS, "error"].map(() => "---").join("|")}|`,
  ...RUTAS.map((e) => `| **${e}** | ${[...RUTAS, "error" as const].map((c) => celda(matriz[e][c])).join(" | ")} |`),
];

const tablaCoste = [
  "| Ruta elegida | Preguntas | Tokens medios (total) | de ellos, re-ranking | Latencia media (ms) |",
  "|---|---|---|---|---|",
  ...costes.map((c) => `| ${c.ruta} | ${c.n} | ${c.n ? c.tokensMedios : "-"} | ${c.n ? c.tokensRerankMedios : "-"} | ${c.n ? c.latenciaMediaMs : "-"} |`),
];

const tablaDetalle = [
  "| # | Frontera | Pregunta | Esperada | Elegida | ¿Acierta? | Tokens | Razón del clasificador |",
  "|---|---|---|---|---|---|---|---|",
  ...conRouter.map((f) => {
    const p = preguntas.find((x) => x.id === f.id)!;
    return `| ${f.id} | ${p.frontera ? "sí" : ""} | ${esc(f.pregunta)} | ${f.esperada} | ${f.elegida ?? "ERROR"}${f.fallback ? " (reserva)" : ""} | ${f.elegida === f.esperada ? "✅" : "❌"} | ${f.tokens} | ${esc(f.razon || f.error || "")} |`;
  }),
];

const informe = `# Evaluación del router

Sesión de Langfuse: \`${sessionId}\`

## Acierto del router

**${a.aciertos}/${a.total} (${a.porcentaje} %)** de las preguntas van a la ruta esperada.${fallos ? ` El clasificador falló y usó la ruta de reserva en ${fallos}.` : ""}

## Matriz de confusión

Filas: ruta esperada. Columnas: ruta elegida. \`·\` = 0.

${tablaMatriz.join("\n")}

## Coste por ruta (con router)

Agrupado por la ruta que se ejecutó. Los tokens medios incluyen el clasificador; los de re-ranking se muestran aparte.

${tablaCoste.join("\n")}

## Coste de no usar router

Las ${preguntas.length} preguntas por la ruta más cara (\`${RUTA_MAS_CARA}\`: densa top-20 → re-ranking → top-3), medido ejecutándolas de verdad y sin clasificador.

| | Tokens totales | de ellos, re-ranking | Latencia total (s) |
|---|---|---|---|
| Con router | ${tCon.tokens} | ${tCon.tokensRerank} | ${(tCon.latenciaMs / 1000).toFixed(1)} |
| Sin router (todo \`${RUTA_MAS_CARA}\`) | ${tSin.tokens} | ${tSin.tokensRerank} | ${(tSin.latenciaMs / 1000).toFixed(1)} |

Ahorro de tokens del router: **${ahorro(tCon.tokens, tSin.tokens)} %**. Ahorro de latencia: **${ahorro(tCon.latenciaMs, tSin.latenciaMs)} %**.

## Detalle por pregunta

${tablaDetalle.join("\n")}
`;

writeFileSync(new URL("../resultados_router.md", import.meta.url), informe);
console.log(`\nAcierto: ${a.aciertos}/${a.total} (${a.porcentaje} %)`);
console.log(`Tokens con router: ${tCon.tokens} · sin router: ${tSin.tokens} · ahorro ${ahorro(tCon.tokens, tSin.tokens)} %`);
console.log("Informe completo en resultados_router.md");

await volcarTrazas();
await cerrarPool();
