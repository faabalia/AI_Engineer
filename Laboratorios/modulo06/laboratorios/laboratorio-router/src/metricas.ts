import { RUTAS, type Ruta } from "./estrategias.js";

// Una ejecución del pipeline sobre una pregunta de prueba.
export interface Fila {
  id: number;
  pregunta: string;
  esperada: Ruta;
  elegida: Ruta | null; // null si el pipeline lanzó un error
  razon: string;
  fallback: boolean;
  tokens: number; // total
  tokensRerank: number;
  latenciaMs: number;
  error?: string;
}

export const porcentaje = (parte: number, total: number): number => (total === 0 ? 0 : Math.round((1000 * parte) / total) / 10);

export function acierto(filas: Fila[]): { aciertos: number; total: number; porcentaje: number } {
  const aciertos = filas.filter((f) => f.elegida === f.esperada).length;
  return { aciertos, total: filas.length, porcentaje: porcentaje(aciertos, filas.length) };
}

// Matriz[esperada][elegida] = nº de preguntas. Las filas con error no tienen
// ruta elegida y se cuentan aparte en la columna "error".
export function matrizConfusion(filas: Fila[]): Record<Ruta, Record<Ruta | "error", number>> {
  const columnas = [...RUTAS, "error" as const];
  const matriz = {} as Record<Ruta, Record<Ruta | "error", number>>;
  for (const e of RUTAS) {
    matriz[e] = {} as Record<Ruta | "error", number>;
    for (const c of columnas) matriz[e][c] = 0;
  }
  for (const f of filas) matriz[f.esperada][f.elegida ?? "error"]++;
  return matriz;
}

export interface CostePorRuta {
  ruta: Ruta;
  n: number;
  tokensMedios: number;
  tokensRerankMedios: number;
  latenciaMediaMs: number;
}

const media = (valores: number[]): number =>
  valores.length === 0 ? 0 : Math.round(valores.reduce((a, b) => a + b, 0) / valores.length);

// Coste agrupado por la ruta que se ejecutó de verdad (la elegida), porque es
// la que ha gastado los tokens. El re-ranking va en su propia columna.
export function costePorRuta(filas: Fila[]): CostePorRuta[] {
  return RUTAS.map((ruta) => {
    const del = filas.filter((f) => f.elegida === ruta && !f.error);
    return {
      ruta,
      n: del.length,
      tokensMedios: media(del.map((f) => f.tokens)),
      tokensRerankMedios: media(del.map((f) => f.tokensRerank)),
      latenciaMediaMs: media(del.map((f) => f.latenciaMs)),
    };
  });
}

export function totales(filas: Fila[]): { tokens: number; tokensRerank: number; latenciaMs: number } {
  const ok = filas.filter((f) => !f.error);
  return {
    tokens: ok.reduce((s, f) => s + f.tokens, 0),
    tokensRerank: ok.reduce((s, f) => s + f.tokensRerank, 0),
    latenciaMs: ok.reduce((s, f) => s + f.latenciaMs, 0),
  };
}

// Cuánto se ahorra (en %) el router frente a la alternativa. Negativo = cuesta más.
export function ahorro(conRouter: number, sinRouter: number): number {
  return sinRouter === 0 ? 0 : Math.round((1000 * (sinRouter - conRouter)) / sinRouter) / 10;
}
