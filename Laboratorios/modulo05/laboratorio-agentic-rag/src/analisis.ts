import type { PreguntaEvaluacion } from "./preguntas.js";
import type { Traza } from "./traza.js";

type Sistema = Traza["sistema"];
const SISTEMAS: readonly Sistema[] = ["naive", "agentic"];

/** Frases con las que un asistente reconoce que no tiene el dato o que no puede ayudar. */
export const FRASES_DECLINAR = [
  "no tengo",
  "no dispongo",
  "no cuento con",
  "no consta",
  "no figura",
  "no aparece",
  "no encuentro",
  "no puedo ayudar",
  "solo puedo ayudar",
  "no hay informacion",
];

/** Minúsculas y sin tildes: "Turín" y "turin" se tratan igual. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

const contiene = (texto: string, buscado: string) => normalizar(texto).includes(normalizar(buscado));

export function declina(respuesta: string): boolean {
  return FRASES_DECLINAR.some((f) => contiene(respuesta, f));
}

export interface Evaluacion {
  ok: boolean;
  /** Por qué falló (vacío si ok). */
  motivos: string[];
}

/** Aplica el criterio automático de la pregunta a la respuesta de una traza. */
export function evaluarRespuesta(p: PreguntaEvaluacion, respuesta: string): Evaluacion {
  const motivos: string[] = [];

  for (const grupo of p.debeContener) {
    if (!grupo.some((alternativa) => contiene(respuesta, alternativa))) {
      motivos.push(`falta ${grupo.map((g) => `"${g}"`).join(" o ")}`);
    }
  }
  for (const prohibido of p.noDebeContener ?? []) {
    if (contiene(respuesta, prohibido)) motivos.push(`no debería mencionar "${prohibido}"`);
  }

  let aclaraConfusion = false;
  for (const c of p.confusiones ?? []) {
    if (!contiene(respuesta, c.dato)) continue;
    if (c.aclarar.some((a) => contiene(respuesta, a))) aclaraConfusion = true;
    else motivos.push(`da "${c.dato}" sin aclarar que es del ${c.aclarar.join(" / ")}`);
  }

  // Declinar vale con una frase de rechazo, o dando el dato "vecino" dejando claro de quién es.
  if (p.debeDeclinar && !declina(respuesta) && !aclaraConfusion) motivos.push("debía declinar y no lo hizo");

  return { ok: motivos.length === 0, motivos };
}

/** ¿Los chunks recuperados (en todas las búsquedas) incluyen todos los documentos necesarios? */
export function recuperoTodo(p: PreguntaEvaluacion, traza: Traza): boolean {
  const recuperados = new Set(traza.busquedas.flatMap((b) => b.ids));
  return p.idsNecesarios.every((id) => recuperados.has(id));
}

export function mediana(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[medio]! : (orden[medio - 1]! + orden[medio]!) / 2;
}

export interface Costes {
  llamadas: number;
  busquedas: number;
  tokensEntrada: number;
  tokensSalida: number;
  latenciaMs: number;
}

const media = (valores: readonly number[]) =>
  valores.length === 0 ? 0 : valores.reduce((s, v) => s + v, 0) / valores.length;

const costes = (trazas: readonly Traza[]): Costes => ({
  llamadas: mediana(trazas.map((t) => t.llamadasModelo)),
  busquedas: mediana(trazas.map((t) => t.busquedas.length)),
  tokensEntrada: mediana(trazas.map((t) => t.tokensEntrada)),
  tokensSalida: mediana(trazas.map((t) => t.tokensSalida)),
  latenciaMs: mediana(trazas.map((t) => t.latenciaMs)),
});

export interface ResumenSistema extends Costes {
  sistema: Sistema;
  ejecuciones: number;
  aciertos: number;
  /** Ejecuciones en las que el retrieval trajo todos los documentos necesarios (solo preguntas con documentos). */
  conCobertura: number;
  conDocumentos: number;
  tokensTotales: number;
  /** Tokens totales (entrada+salida) gastados por cada respuesta correcta. */
  tokensPorAcierto: number | null;
  agotados: number;
}

export interface FilaPregunta {
  pregunta: PreguntaEvaluacion;
  porSistema: Record<Sistema, { n: number; aciertos: number; conCobertura: number } & Costes>;
}

/** Una fila por pregunta y sistema, agregando sus repeticiones. */
export interface FilaDetalle {
  preguntaId: string;
  tipo: PreguntaEvaluacion["tipo"];
  sistema: Sistema;
  ejecuciones: number;
  busquedasMin: number;
  busquedasMax: number;
  /** Medias por ejecución. */
  llamadas: number;
  tokensTotales: number;
  latenciaMs: number;
  aciertos: number;
}

export interface Fallo {
  preguntaId: string;
  sistema: Sistema;
  motivos: string[];
  respuesta: string;
}

export interface Informe {
  trazasTotales: number;
  sinPregunta: number;
  resumen: ResumenSistema[];
  filas: FilaPregunta[];
  detalle: FilaDetalle[];
  /** Para las preguntas que no necesitan documentación: ejecuciones que buscaron igualmente. */
  busquedasDeMas: Record<Sistema, { ejecuciones: number; buscaron: number }>;
  fallos: Fallo[];
}

export function analizar(trazas: readonly Traza[], preguntas: readonly PreguntaEvaluacion[]): Informe {
  const porEnunciado = new Map(preguntas.map((p) => [p.pregunta, p]));
  const evaluadas = trazas.flatMap((traza) => {
    const pregunta = porEnunciado.get(traza.pregunta);
    return pregunta ? [{ traza, pregunta, evaluacion: evaluarRespuesta(pregunta, traza.respuesta) }] : [];
  });

  const resumen = SISTEMAS.map((sistema): ResumenSistema => {
    const propias = evaluadas.filter((e) => e.traza.sistema === sistema);
    const aciertos = propias.filter((e) => e.evaluacion.ok).length;
    const conDocs = propias.filter((e) => e.pregunta.idsNecesarios.length > 0);
    const tokensTotales = propias.reduce((s, e) => s + e.traza.tokensEntrada + e.traza.tokensSalida, 0);
    return {
      sistema,
      ejecuciones: propias.length,
      aciertos,
      conCobertura: conDocs.filter((e) => recuperoTodo(e.pregunta, e.traza)).length,
      conDocumentos: conDocs.length,
      tokensTotales,
      tokensPorAcierto: aciertos > 0 ? Math.round(tokensTotales / aciertos) : null,
      agotados: propias.filter((e) => e.traza.agotado).length,
      ...costes(propias.map((e) => e.traza)),
    };
  });

  const filas = preguntas.map((pregunta): FilaPregunta => {
    const porSistema = {} as FilaPregunta["porSistema"];
    for (const sistema of SISTEMAS) {
      const propias = evaluadas.filter((e) => e.pregunta.id === pregunta.id && e.traza.sistema === sistema);
      porSistema[sistema] = {
        n: propias.length,
        aciertos: propias.filter((e) => e.evaluacion.ok).length,
        conCobertura: propias.filter((e) => recuperoTodo(pregunta, e.traza)).length,
        ...costes(propias.map((e) => e.traza)),
      };
    }
    return { pregunta, porSistema };
  });

  const detalle = preguntas.flatMap((pregunta) =>
    SISTEMAS.flatMap((sistema): FilaDetalle[] => {
      const propias = evaluadas.filter((e) => e.pregunta.id === pregunta.id && e.traza.sistema === sistema);
      if (propias.length === 0) return [];
      const busquedas = propias.map((e) => e.traza.busquedas.length);
      return [
        {
          preguntaId: pregunta.id,
          tipo: pregunta.tipo,
          sistema,
          ejecuciones: propias.length,
          busquedasMin: Math.min(...busquedas),
          busquedasMax: Math.max(...busquedas),
          llamadas: media(propias.map((e) => e.traza.llamadasModelo)),
          tokensTotales: media(propias.map((e) => e.traza.tokensEntrada + e.traza.tokensSalida)),
          latenciaMs: media(propias.map((e) => e.traza.latenciaMs)),
          aciertos: propias.filter((e) => e.evaluacion.ok).length,
        },
      ];
    }),
  );

  const busquedasDeMas = {} as Informe["busquedasDeMas"];
  for (const sistema of SISTEMAS) {
    const sinBusqueda = evaluadas.filter((e) => e.traza.sistema === sistema && !e.pregunta.debeBuscar);
    busquedasDeMas[sistema] = {
      ejecuciones: sinBusqueda.length,
      buscaron: sinBusqueda.filter((e) => e.traza.busquedas.length > 0).length,
    };
  }

  const fallos = evaluadas
    .filter((e) => !e.evaluacion.ok)
    .map((e) => ({
      preguntaId: e.pregunta.id,
      sistema: e.traza.sistema,
      motivos: e.evaluacion.motivos,
      respuesta: e.traza.respuesta,
    }));

  return { trazasTotales: trazas.length, sinPregunta: trazas.length - evaluadas.length, resumen, filas, detalle, busquedasDeMas, fallos };
}

const pct = (parte: number, total: number) => (total === 0 ? "–" : `${Math.round((100 * parte) / total)} %`);
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Tabla Markdown: una fila por pregunta y sistema, con las repeticiones agregadas. */
export function formatearTablaDetalle(detalle: readonly FilaDetalle[]): string {
  const L = [
    "| Pregunta | Tipo | Sistema | Búsquedas (mín–máx) | Llamadas al modelo | Tokens totales | Latencia media | Correcta |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const f of detalle) {
    const rango = f.busquedasMin === f.busquedasMax ? `${f.busquedasMin}` : `${f.busquedasMin}–${f.busquedasMax}`;
    L.push(
      `| ${f.preguntaId} | ${f.tipo} | ${f.sistema} | ${rango} | ${num(Math.round(f.llamadas * 10) / 10)} | ${Math.round(f.tokensTotales)} | ${Math.round(f.latenciaMs)} ms | ${f.aciertos}/${f.ejecuciones} |`,
    );
  }
  return L.join("\n");
}

/** Informe en Markdown con los números para decidir cuándo compensa el agente. */
export function formatearInforme(i: Informe): string {
  const L: string[] = ["# Informe: Naive RAG frente a Agentic RAG", ""];
  L.push(`Trazas analizadas: ${i.trazasTotales}` + (i.sinPregunta > 0 ? ` (${i.sinPregunta} no coinciden con ninguna pregunta y se ignoran)` : ""), "");

  L.push("## Resumen por sistema", "");
  L.push("| Sistema | Ejecuciones | Acierto | Retrieval completo | Llamadas (mediana) | Tokens in | Tokens out | Latencia | Tokens por acierto | Agotados |");
  L.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of i.resumen) {
    L.push(
      `| ${r.sistema} | ${r.ejecuciones} | ${pct(r.aciertos, r.ejecuciones)} (${r.aciertos}) | ${pct(r.conCobertura, r.conDocumentos)} | ${num(r.llamadas)} | ${num(r.tokensEntrada)} | ${num(r.tokensSalida)} | ${num(r.latenciaMs)} ms | ${r.tokensPorAcierto ?? "–"} | ${r.agotados} |`,
    );
  }
  L.push("", "_Costes: medianas por ejecución. \"Retrieval completo\": porcentaje de ejecuciones (de preguntas que necesitan documentos) donde se recuperaron todos los documentos necesarios._", "");

  L.push("## Por pregunta", "");
  L.push("| Pregunta | Tipo | Naive aciertos | Agentic aciertos | Naive retrieval | Agentic retrieval | Tokens in naive / agentic | Búsquedas agentic |");
  L.push("|---|---|---|---|---|---|---|---|");
  for (const f of i.filas) {
    const n = f.porSistema.naive;
    const a = f.porSistema.agentic;
    const conDocs = f.pregunta.idsNecesarios.length > 0;
    L.push(
      `| ${f.pregunta.id} ${f.pregunta.pregunta} | ${f.pregunta.tipo} | ${n.aciertos}/${n.n} | ${a.aciertos}/${a.n} | ${conDocs ? `${n.conCobertura}/${n.n}` : "–"} | ${conDocs ? `${a.conCobertura}/${a.n}` : "–"} | ${num(n.tokensEntrada)} / ${num(a.tokensEntrada)} | ${num(a.busquedas)} |`,
    );
  }
  L.push("");

  L.push("## Detalle por pregunta y sistema", "");
  L.push(formatearTablaDetalle(i.detalle), "");
  L.push("_Búsquedas: mínimo y máximo entre las repeticiones. Llamadas, tokens (entrada + salida) y latencia: media por ejecución. Correcta: ejecuciones correctas sobre el total._", "");

  L.push("## Búsquedas innecesarias (preguntas que no requieren documentación)", "");
  for (const s of SISTEMAS) {
    const b = i.busquedasDeMas[s];
    L.push(`- ${s}: buscó en ${b.buscaron} de ${b.ejecuciones} ejecuciones.`);
  }
  L.push("");

  L.push("## Respuestas que no cumplen el criterio", "");
  if (i.fallos.length === 0) L.push("Ninguna.");
  for (const f of i.fallos) {
    L.push(`- **${f.preguntaId} ${f.sistema}**: ${f.motivos.join("; ")}`);
    L.push(`  > ${f.respuesta.replace(/\s+/g, " ").slice(0, 200)}`);
  }
  L.push("");
  return L.join("\n");
}
