import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { cerrarPool } from "./db.js";
import { answerQuestion, MODOS, type Modo } from "./rag.js";
import { volcarTrazas } from "./traza.js";

interface PreguntaPrueba {
  id: number;
  tipo: string;
  pregunta: string;
  docs_esperados: number[];
}

interface Fila {
  pregunta: PreguntaPrueba;
  modo: Modo;
  top3: number[];
  acierta: boolean;
  tokens: number;
  latenciaMs: number;
  error?: string;
}

const preguntas: PreguntaPrueba[] = JSON.parse(
  readFileSync(new URL("../preguntas.json", import.meta.url), "utf8"),
);

// Todas las trazas de esta evaluación comparten sesión en Langfuse.
const sessionId = `evaluacion-${new Date().toISOString()}-${randomUUID().slice(0, 8)}`;
const filas: Fila[] = [];

for (const pregunta of preguntas) {
  for (const modo of MODOS) {
    try {
      const r = await answerQuestion(pregunta.pregunta, modo, { sessionId });
      const top3 = r.hits.map((h) => h.id);
      filas.push({
        pregunta,
        modo,
        top3,
        acierta: top3.some((id) => pregunta.docs_esperados.includes(id)),
        tokens: r.tokens,
        latenciaMs: r.latenciaMs,
      });
    } catch (error) {
      filas.push({ pregunta, modo, top3: [], acierta: false, tokens: 0, latenciaMs: 0, error: String(error) });
    }
    const f = filas[filas.length - 1];
    console.log(`P${pregunta.id} ${modo.padEnd(10)} top-3 [${f.top3.join(", ")}] ${f.acierta ? "✅" : "❌"}${f.error ? ` ${f.error}` : ""}`);
  }
}

const detalle = [
  "| # | Tipo | Pregunta | Esperados | Modo | Top-3 | Acierta | Tokens | Latencia (ms) |",
  "|---|---|---|---|---|---|---|---|---|",
  ...filas.map(
    (f) =>
      `| ${f.pregunta.id} | ${f.pregunta.tipo} | ${f.pregunta.pregunta.replaceAll("|", "\\|")} | ${f.pregunta.docs_esperados.join(", ")} | ${f.modo} | ${f.top3.join(", ") || "-"} | ${f.acierta ? "✅" : "❌"} | ${f.tokens} | ${f.latenciaMs} |`,
  ),
];

const resumen = [
  "| Modo | Aciertos | % acierto | Tokens medios | Latencia media (ms) |",
  "|---|---|---|---|---|",
  ...MODOS.map((modo) => {
    const del = filas.filter((f) => f.modo === modo);
    const aciertos = del.filter((f) => f.acierta).length;
    const media = (campo: "tokens" | "latenciaMs") =>
      Math.round(del.reduce((suma, f) => suma + f[campo], 0) / del.length);
    return `| ${modo} | ${aciertos}/${del.length} | ${Math.round((100 * aciertos) / del.length)} % | ${media("tokens")} | ${media("latenciaMs")} |`;
  }),
];

const informe = `# Evaluación de retrieval\n\nSesión de Langfuse: \`${sessionId}\`\n\n## Resumen por modo\n\n${resumen.join("\n")}\n\n## Detalle\n\n${detalle.join("\n")}\n`;
writeFileSync(new URL("../resultados.md", import.meta.url), informe);
console.log(`\n${resumen.join("\n")}\n\nInforme completo en resultados.md`);

await volcarTrazas();
await cerrarPool();
