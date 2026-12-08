import type { Search } from "./buscador.js";
import type { Chat } from "./chat.js";
import type { PreguntaEvaluacion } from "./preguntas.js";
import type { Resultado, Traza } from "./traza.js";

/** Un sistema RAG: naive y agentic encajan en esta firma. */
export type Sistema = { nombre: Traza["sistema"]; ejecutar: (search: Search, pregunta: string, chat: Chat) => Promise<Resultado> };

export interface ErrorEjecucion {
  preguntaId: string;
  sistema: string;
  repeticion: number;
  mensaje: string;
}

export interface OpcionesLote {
  preguntas: readonly PreguntaEvaluacion[];
  sistemas: readonly Sistema[];
  repeticiones: number;
  pausaMs: number;
  search: Search;
  chat: Chat;
  /** Guarda cada traza (en producción, registrarTraza sobre trazas.json). */
  registrar: (traza: Traza) => Promise<void>;
  /** Inyectables para probar sin esperar ni imprimir. */
  dormir?: (ms: number) => Promise<void>;
  log?: (linea: string) => void;
}

const dormirReal = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Lanza cada pregunta con cada sistema, `repeticiones` veces, con pausa entre llamadas.
 * Orden: repetición -> pregunta -> sistema. Así, si algo se corta o el proxy se degrada a mitad,
 * las repeticiones completas ya hechas siguen siendo comparables entre sistemas.
 * Un fallo (p. ej. un 429) se anota y el lote sigue: no se pierden las demás ejecuciones.
 */
export async function ejecutarLote(op: OpcionesLote): Promise<{ ejecutadas: number; errores: ErrorEjecucion[] }> {
  const dormir = op.dormir ?? dormirReal;
  const log = op.log ?? (() => {});
  const total = op.preguntas.length * op.sistemas.length * op.repeticiones;
  const errores: ErrorEjecucion[] = [];
  let hechas = 0;
  let ejecutadas = 0;

  for (let repeticion = 1; repeticion <= op.repeticiones; repeticion++) {
    for (const p of op.preguntas) {
      for (const sistema of op.sistemas) {
        if (hechas > 0) await dormir(op.pausaMs);
        hechas++;
        const etiqueta = `[${hechas}/${total}] ${p.id} ${sistema.nombre} rep ${repeticion}`;
        try {
          const { traza } = await sistema.ejecutar(op.search, p.pregunta, op.chat);
          await op.registrar(traza);
          ejecutadas++;
          log(
            `${etiqueta}: ${traza.llamadasModelo} llamada(s), ${traza.busquedas.length} búsqueda(s), ` +
              `${traza.tokensEntrada}/${traza.tokensSalida} tokens, ${traza.latenciaMs} ms` +
              (traza.agotado ? " (AGOTADO)" : ""),
          );
        } catch (error) {
          const mensaje = error instanceof Error ? error.message : String(error);
          errores.push({ preguntaId: p.id, sistema: sistema.nombre, repeticion, mensaje });
          log(`${etiqueta}: ERROR ${mensaje}`);
        }
      }
    }
  }
  return { ejecutadas, errores };
}
