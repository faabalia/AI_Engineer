/** Similitud coseno entre dos vectores: 1 = misma dirección, 0 = ortogonales. Más es mejor. */
export function similitudCoseno(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Los vectores tienen distinta dimensión (${a.length} y ${b.length})`);
  }
  let producto = 0;
  let normaA = 0;
  let normaB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    producto += x * y;
    normaA += x * x;
    normaB += y * y;
  }
  if (normaA === 0 || normaB === 0) return 0; // evita dividir entre cero
  return producto / (Math.sqrt(normaA) * Math.sqrt(normaB));
}
