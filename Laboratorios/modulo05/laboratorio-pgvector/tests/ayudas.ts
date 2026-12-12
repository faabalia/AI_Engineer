// Embedding FALSO y determinista para los tests. Cada texto se convierte en un
// vector de 4 números según las palabras que contiene:
//   dim 0: baja / cancelación     dim 1: horario / apertura
//   dim 2: clases (yoga, spinning) dim 3: constante pequeña (evita la norma 0)
// Así sabemos de antemano qué documento tiene que ganar para cada pregunta.
// Igual, pero con 1024 dimensiones (rellenando con ceros): la columna de
// pgvector es vector(1024) y rechaza vectores de otro tamaño.
export function vectorFalso1024(texto: string): number[] {
  return [...vectorFalso(texto), ...new Array<number>(1020).fill(0)];
}

export function vectorFalso(texto: string): number[] {
  const cuenta = (re: RegExp) => (texto.match(re) ?? []).length;
  return [
    cuenta(/baja|cancelaci/gi),
    cuenta(/horario|apertura|abre/gi),
    cuenta(/clase|yoga|spinning/gi),
    0.1,
  ];
}
