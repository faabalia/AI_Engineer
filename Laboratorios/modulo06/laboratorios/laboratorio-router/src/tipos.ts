// El contrato. Todos los buscadores devuelven una lista de Hit ordenada de
// mejor a peor, así que cualquier modo se puede cambiar por otro.
export interface Hit {
  id: number;
  titulo: string;
  texto: string;
  score: number; // su escala depende del buscador: no se comparan entre buscadores
}

export type Search = (pregunta: string, k: number) => Promise<Hit[]>;
