import { randomUUID } from "node:crypto";
import { denseSearch, hybridSearch, resumenHits } from "./busqueda.js";
import { getPool } from "./db.js";
import { STRATEGIES, type Ruta } from "./estrategias.js";
import { generarRespuesta, rewriteQuery } from "./llm.js";
import { rerank } from "./rerank.js";
import { respuestaDirecta, respuestaRechazo } from "./respuestas.js";
import { classifyQuery } from "./router.js";
import type { Hit } from "./tipos.js";
import { abrirTraza, type Fase } from "./traza.js";

// Tokens de cada paso por separado. `busqueda` son los de los embeddings de la
// búsqueda (la base de datos no gasta tokens); `total` es la suma de todo.
export interface TokensPorPaso {
  clasificador: number;
  reescritura: number;
  busqueda: number;
  reranking: number;
  generacion: number;
  total: number;
}

export interface RespuestaRouter {
  respuesta: string;
  ruta: Ruta;
  razon: string;
  fallback: boolean; // el clasificador falló y se usó la ruta de reserva
  ids: number[]; // ids de los chunks usados como contexto (vacío si no hay búsqueda)
  buscado: boolean; // ¿se llamó a la base de datos y a los embeddings?
  tokens: TokensPorPaso;
  latenciaMs: number;
  sessionId: string;
  traceId: string | null;
}

// Ejecuta fn y devuelve su resultado junto a los tokens que gastó. El contador
// es compartido y acumulativo: lo que gasta un paso es la diferencia.
async function medir<T>(fase: Fase, fn: () => Promise<T>): Promise<{ valor: T; tokens: number }> {
  const antes = fase.tokens;
  const valor = await fn();
  return { valor, tokens: fase.tokens - antes };
}

export async function answerQuestion(
  pregunta: string,
  opciones: { sessionId?: string; forzarRuta?: Ruta } = {},
): Promise<RespuestaRouter> {
  const sessionId = opciones.sessionId ?? randomUUID();
  const traza = abrirTraza("router", sessionId, { pregunta });
  const { raiz } = traza;
  const inicio = performance.now();
  const tokens: TokensPorPaso = { clasificador: 0, reescritura: 0, busqueda: 0, reranking: 0, generacion: 0, total: 0 };

  try {
    // 1. Clasificar. Es lo único que se hace siempre.
    //    Con `forzarRuta` (solo para medir el coste de NO usar router) se salta el
    //    clasificador: ni se llama al modelo ni se pagan sus tokens.
    const clasif = await medir(raiz, () =>
      opciones.forzarRuta
        ? raiz.fase("ruta-forzada", { ruta: opciones.forzarRuta }, async () => ({
            strategy: opciones.forzarRuta as Ruta,
            reason: "ruta forzada: sin clasificador",
            fallback: false,
          }))
        : raiz.fase("clasificacion", { pregunta }, (f) => classifyQuery(pregunta, f)),
    );
    const { strategy: ruta, reason: razon, fallback } = clasif.valor;
    tokens.clasificador = clasif.tokens;

    // 2. La receta de la ruta. A partir de aquí solo se lee `receta`, nunca la ruta por nombre.
    const receta = STRATEGIES[ruta];
    let hits: Hit[] = [];
    let respuesta: string;

    if (!receta.search) {
      // Sin búsqueda: ni base de datos ni embeddings. La traza lo deja dicho.
      await raiz.fase("sin-busqueda", { ruta }, async () => ({ baseDeDatos: false, embeddings: false }), {
        salida: () => ({ baseDeDatos: false, embeddings: false, motivo: `la ruta ${ruta} no busca` }),
      });
      const r = await medir(raiz, () =>
        receta.respuesta === "rechazo" ? respuestaRechazo(raiz) : respuestaDirecta(pregunta, raiz),
      );
      respuesta = r.valor;
      tokens.generacion = r.tokens;
    } else {
      const indexados = await raiz.fase(
        "documentos-indexados",
        {},
        async () => (await getPool().query<{ n: number }>("SELECT count(*)::int AS n FROM chunks")).rows[0].n,
        { salida: (n) => ({ documentos: n }) },
      );
      if (indexados === 0) throw new Error("No hay documentos indexados: ejecuta `npm run indexar`.");

      // 3. Reescritura (si la receta lo pide).
      let consulta = pregunta;
      if (receta.rewrite) {
        const r = await medir(raiz, () => raiz.fase("reescritura", { pregunta }, (f) => rewriteQuery(pregunta, f)));
        consulta = r.valor;
        tokens.reescritura = r.tokens;
      }

      // 4. Recuperar `candidatos`. Con re-ranking son más que topN: si se cortara
      //    antes, el re-ranking no tendría nada que subir.
      const busqueda = receta.hybrid ? hybridSearch : denseSearch;
      const b = await medir(raiz, () => busqueda(consulta, receta.candidatos, raiz));
      tokens.busqueda = b.tokens;
      let candidatos = b.valor;

      // 5. Re-ranking (si la receta lo pide) y corte a topN.
      if (receta.rerank) {
        const r = await medir(raiz, () => rerank(pregunta, candidatos, receta.topN, raiz));
        candidatos = r.valor;
        tokens.reranking = r.tokens;
      }
      hits = candidatos.slice(0, receta.topN);

      // 6. Generar con el contexto.
      const g = await medir(raiz, () => generarRespuesta(pregunta, hits, raiz));
      respuesta = g.valor;
      tokens.generacion = g.tokens;
    }

    tokens.total = raiz.tokens;
    const resultado: RespuestaRouter = {
      respuesta,
      ruta,
      razon,
      fallback,
      ids: hits.map((h) => h.id),
      buscado: receta.search,
      tokens,
      latenciaMs: Math.round(performance.now() - inicio),
      sessionId,
      traceId: traza.id,
    };
    traza.cerrar({ ruta, razon, fallback, buscado: resultado.buscado, top: resumenHits(hits), tokens, latenciaMs: resultado.latenciaMs, respuesta });
    return resultado;
  } catch (error) {
    traza.cerrar({ error: String(error) });
    throw error;
  }
}
