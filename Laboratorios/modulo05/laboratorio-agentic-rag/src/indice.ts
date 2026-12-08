import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import type { Documento } from "./corpus.js";

/** Función que convierte textos en vectores. Es lo único que el índice necesita saber del proveedor. */
export type Embedder = (textos: string[]) => Promise<number[][]>;

export interface EntradaIndice {
  id: string;
  /** Huella del texto embebido: si el documento cambia, el índice queda obsoleto. */
  hash: string;
  vector: number[];
}

export interface Indice {
  /** Modelo con el que se calcularon los vectores: consulta e indexación deben usar el mismo. */
  modelo: string;
  documentos: EntradaIndice[];
}

/** Texto que se convierte en vector: el título aporta contexto al chunk. */
export function textoParaEmbedding(doc: Documento): string {
  return `${doc.titulo}\n${doc.texto}`;
}

function huella(texto: string): string {
  return createHash("sha256").update(texto).digest("hex");
}

export async function construirIndice(
  corpus: readonly Documento[],
  embed: Embedder,
  modelo: string,
): Promise<Indice> {
  const textos = corpus.map(textoParaEmbedding);
  const vectores = await embed(textos); // una sola llamada para todo el corpus
  if (vectores.length !== corpus.length) {
    throw new Error(`Se pidieron ${corpus.length} embeddings y llegaron ${vectores.length}`);
  }
  return {
    modelo,
    documentos: corpus.map((doc, i) => ({
      id: doc.id,
      hash: huella(textos[i]!),
      vector: vectores[i]!,
    })),
  };
}

/** ¿Sirve este índice para este corpus y este modelo de embeddings? */
export function indiceVigente(indice: Indice, corpus: readonly Documento[], modelo: string): boolean {
  if (indice.modelo !== modelo || indice.documentos.length !== corpus.length) return false;
  return corpus.every((doc, i) => {
    const entrada = indice.documentos[i];
    return entrada?.id === doc.id && entrada.hash === huella(textoParaEmbedding(doc));
  });
}

/**
 * Carga indice.json si sigue vigente; si no existe o está obsoleto, lo reconstruye y lo guarda.
 * Así los embeddings se calculan una vez y no en cada ejecución.
 */
export async function cargarOConstruirIndice(opciones: {
  ruta: string;
  corpus: readonly Documento[];
  embed: Embedder;
  modelo: string;
}): Promise<{ indice: Indice; reconstruido: boolean }> {
  const { ruta, corpus, embed, modelo } = opciones;
  if (existsSync(ruta)) {
    const guardado = JSON.parse(await readFile(ruta, "utf8")) as Indice;
    if (indiceVigente(guardado, corpus, modelo)) return { indice: guardado, reconstruido: false };
  }
  const indice = await construirIndice(corpus, embed, modelo);
  await writeFile(ruta, JSON.stringify(indice), "utf8");
  return { indice, reconstruido: true };
}
