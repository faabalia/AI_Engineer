const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface OpcionesLotes {
  tamano: number;
  maxIntentos: number;
  esperaBaseMs: number;
  esperaMaxMs?: number;
  pausaEntreLotesMs: number;
  esperar?: (ms: number) => Promise<void>;
  alProgreso?: (hechos: number, total: number) => void;
}

export const OPCIONES_POR_DEFECTO: OpcionesLotes = {
  tamano: 50,
  maxIntentos: 10,
  esperaBaseMs: 2000,
  esperaMaxMs: 30_000,
  pausaEntreLotesMs: 2000,
};

/**
 * Embebe los textos por lotes. Si un lote falla (p. ej. 429 del proxy) reintenta con
 * espera exponencial; si agota los intentos, propaga el error.
 */
export async function embedirPorLotes(
  textos: string[],
  embedir: (lote: string[]) => Promise<number[][]>,
  opciones: OpcionesLotes = OPCIONES_POR_DEFECTO,
): Promise<number[][]> {
  const dormir = opciones.esperar ?? esperar;
  const vectores: number[][] = [];
  for (let i = 0; i < textos.length; i += opciones.tamano) {
    const lote = textos.slice(i, i + opciones.tamano);
    for (let intento = 1; ; intento++) {
      try {
        vectores.push(...(await embedir(lote)));
        break;
      } catch (error) {
        if (intento >= opciones.maxIntentos) throw error;
        await dormir(Math.min(opciones.esperaBaseMs * 2 ** (intento - 1), opciones.esperaMaxMs ?? Infinity));
      }
    }
    opciones.alProgreso?.(vectores.length, textos.length);
    if (vectores.length < textos.length) await dormir(opciones.pausaEntreLotesMs);
  }
  return vectores;
}
