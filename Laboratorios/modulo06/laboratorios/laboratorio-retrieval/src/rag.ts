import { randomUUID } from "node:crypto";
import { denseSearch, fusionar, hybridSearch, resumenHits } from "./busqueda.js";
import { getPool } from "./db.js";
import { expandQuery, generarRespuesta, judgeRewrite, rewriteQuery } from "./llm.js";
import type { Hit } from "./tipos.js";
import { abrirTraza, type Fase } from "./traza.js";

export const MODOS = ["dense", "rewrite", "multiquery", "hybrid"] as const;
export type Modo = (typeof MODOS)[number];

const K_BUSQUEDA = 10; // candidatos que pide cada búsqueda
const K_CONTEXTO = 3; // chunks que ve el modelo al generar
const N_VARIANTES = 3;

export interface Respuesta {
  respuesta: string;
  hits: Hit[]; // top-3 usado como contexto
  modo: Modo;
  tokens: number;
  latenciaMs: number;
  sessionId: string;
  traceId: string | null;
  detalle: { rewrite?: boolean; motivo?: string; preguntaReescrita?: string; variantes?: string[] };
}

type Detalle = Respuesta["detalle"];

async function recuperar(pregunta: string, modo: Modo, fase: Fase, detalle: Detalle): Promise<Hit[]> {
  switch (modo) {
    case "dense":
      return denseSearch(pregunta, K_BUSQUEDA, fase);

    case "rewrite": {
      const hits = await denseSearch(pregunta, K_BUSQUEDA, fase);
      const veredicto = await fase.fase("juez", { pregunta, hits: resumenHits(hits) }, (f) =>
        judgeRewrite(pregunta, hits, f),
      );
      detalle.rewrite = veredicto.rewrite;
      detalle.motivo = veredicto.reason;
      if (!veredicto.rewrite) return hits;

      const reescrita = await fase.fase("reescritura", { pregunta }, (f) => rewriteQuery(pregunta, f));
      detalle.preguntaReescrita = reescrita;
      return denseSearch(reescrita, K_BUSQUEDA, fase);
    }

    case "multiquery": {
      const variantes = await fase.fase("expansion", { pregunta, n: N_VARIANTES }, (f) =>
        expandQuery(pregunta, N_VARIANTES, f),
      );
      detalle.variantes = variantes;
      const listas = await Promise.all([pregunta, ...variantes].map((q) => denseSearch(q, K_BUSQUEDA, fase)));
      return fusionar(listas, fase);
    }

    case "hybrid":
      return hybridSearch(pregunta, K_BUSQUEDA, fase);
  }
}

export async function answerQuestion(
  pregunta: string,
  modo: Modo,
  opciones: { sessionId?: string } = {},
): Promise<Respuesta> {
  const sessionId = opciones.sessionId ?? randomUUID();
  const traza = abrirTraza(`rag-${modo}`, sessionId, { pregunta, modo });
  const { raiz } = traza;
  const detalle: Detalle = {};
  const inicio = performance.now();

  try {
    const indexados = await raiz.fase(
      "documentos-indexados",
      {},
      async () => (await getPool().query<{ n: number }>("SELECT count(*)::int AS n FROM chunks")).rows[0].n,
      { salida: (n) => ({ documentos: n }) },
    );
    if (indexados === 0) throw new Error("No hay documentos indexados: ejecuta `npm run indexar`.");

    const candidatos = await recuperar(pregunta, modo, raiz, detalle);
    const hits = candidatos.slice(0, K_CONTEXTO);
    const respuesta = await generarRespuesta(pregunta, hits, raiz);

    const resultado: Respuesta = {
      respuesta,
      hits,
      modo,
      tokens: raiz.tokens,
      latenciaMs: Math.round(performance.now() - inicio),
      sessionId,
      traceId: traza.id,
      detalle,
    };
    traza.cerrar({ respuesta, top3: resumenHits(hits), tokens: resultado.tokens, latenciaMs: resultado.latenciaMs, ...detalle });
    return resultado;
  } catch (error) {
    traza.cerrar({ error: String(error) });
    throw error;
  }
}
