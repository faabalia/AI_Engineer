// Comparación de resultados para las pruebas de negocio: filas del pipeline frente a mi SQL de referencia.
// Separado de pruebas.ts (que ejecuta código al importarse) para poder probarlo con tests unitarios.

export type Row = Record<string, unknown>;

/** Valores de una fila, normalizados y sin nombres de columna (el modelo puede poner otros alias). */
export function normalizeRow(row: Row): string[] {
  return Object.values(row)
    .map((v) => {
      const s = String(v);
      return /^-?\d+(\.\d+)?$/.test(s) ? String(Number(s)) : s; // "12.50" y "12.5" son el mismo número
    })
    .sort();
}

/** ¿Contiene la fila `got` todos los valores de la fila `expected`? (admite columnas de más, como un id) */
export function containsValues(expected: Row, got: Row): boolean {
  const pool = normalizeRow(got);
  for (const value of normalizeRow(expected)) {
    const i = pool.indexOf(value);
    if (i === -1) return false;
    pool.splice(i, 1); // cada valor solo puede usarse una vez
  }
  return true;
}

/**
 * Mismas filas que la referencia: mismo número, y cada fila esperada contenida en la obtenida.
 * El modelo puede añadir columnas útiles (un id, un nombre) sin que eso cambie los números.
 */
export function sameRows(expected: Row[], got: Row[], ordenado: boolean): boolean {
  if (expected.length !== got.length) return false;
  if (ordenado) return expected.every((e, i) => containsValues(e, got[i]));
  const unused = [...got];
  return expected.every((e) => {
    const i = unused.findIndex((g) => containsValues(e, g));
    if (i === -1) return false;
    unused.splice(i, 1);
    return true;
  });
}

/**
 * Comprobación aproximada del texto: los números grandes de las filas deben aparecer en la respuesta
 * (con cualquier separador de miles). Devuelve los que faltan.
 */
export function missingNumbers(rows: Row[], answer: string): string[] {
  const strip = (s: string) => s.replace(/(?<=\d)[.,](?=\d)/g, "");
  const text = strip(answer);
  const missing: string[] = [];
  for (const row of rows) {
    for (const v of Object.values(row)) {
      const s = String(v);
      if (/^-?\d+(\.\d+)?$/.test(s) && s.replace(/\D/g, "").length > 2 && !text.includes(strip(s))) {
        missing.push(s);
      }
    }
  }
  return missing;
}
