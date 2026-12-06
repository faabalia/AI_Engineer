import { OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";
import type { Document } from "@langchain/core/documents";
import type { Config } from "./config.js";

export function crearEmbeddings(config: Config): OpenAIEmbeddings {
  return new OpenAIEmbeddings({
    model: config.modeloEmbedding,
    // Por defecto el SDK pide base64 y lo decodifica como float32; con el proxy de la
    // academia eso daba vectores basura (~1e-38) y todos los scores 0. Pedimos floats.
    encodingFormat: "float",
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseUrl },
  });
}

/** Las dimensiones son la longitud de cualquier vector: no se fijan a mano. */
export function dimensionesDe(vectores: number[][]): number {
  const primero = vectores[0];
  if (!primero) {
    throw new Error("No hay vectores: no se pueden calcular las dimensiones.");
  }
  return primero.length;
}

/** Conecta con una colección que ya existe (para buscar). */
export function abrirAlmacen(config: Config, embeddings: OpenAIEmbeddings): QdrantVectorStore {
  return new QdrantVectorStore(embeddings, {
    url: config.qdrantUrl,
    collectionName: config.coleccion,
  });
}

/**
 * Borra la colección si existe, la crea con similitud coseno y guarda
 * los vectores junto con el texto original (pageContent) y los metadatos (categoría...).
 */
export async function guardarVectores(
  config: Config,
  embeddings: OpenAIEmbeddings,
  documentos: Document[],
  vectores: number[][],
): Promise<QdrantVectorStore> {
  const almacen = new QdrantVectorStore(embeddings, {
    url: config.qdrantUrl,
    collectionName: config.coleccion,
    collectionConfig: { vectors: { size: dimensionesDe(vectores), distance: "Cosine" } },
  });
  await almacen.client.deleteCollection(config.coleccion); // idempotente: no falla si no existe
  await almacen.ensureCollection();
  await almacen.addVectors(vectores, documentos);
  return almacen;
}
