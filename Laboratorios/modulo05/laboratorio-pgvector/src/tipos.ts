// El contrato. Todo el código del RAG depende SOLO de estos tipos.
// Ningún campo menciona el almacén (memoria, pgvector, Qdrant...):
// así se puede cambiar de almacén sin tocar el resto.

export interface Resultado {
  id: number;
  titulo: string;
  fuente: string;
  fecha: string; // AAAA-MM-DD
  texto: string;
  similitud: number; // coseno: de -1 a 1, más es mejor
}

// Un buscador es cualquier función que, dada una pregunta, devuelve los k
// chunks más parecidos.
export type Search = (pregunta: string, k: number) => Promise<Resultado[]>;
