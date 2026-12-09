import { QdrantClient } from "@qdrant/js-client-rest";

export interface ConfigHnsw {
  /** Conexiones por nodo del grafo. */
  m: number;
  /** Candidatos evaluados al construir el índice. */
  efConstruct: number;
  /** KB a partir de los cuales Qdrant construye el índice (por defecto 10000, más que nuestros datos). */
  indexingThreshold: number;
  /** KB por debajo de los cuales las consultas filtradas hacen escaneo completo en vez de HNSW. */
  fullScanThreshold: number;
}

export function crearCliente(url: string): QdrantClient {
  return new QdrantClient({ url, checkCompatibility: false });
}

export function nombreColeccionHnsw(base: string, cfg: Pick<ConfigHnsw, "m" | "efConstruct">): string {
  return `${base}-m${cfg.m}-ef${cfg.efConstruct}`;
}

export async function existeColeccion(cliente: QdrantClient, nombre: string): Promise<boolean> {
  return (await cliente.getCollections()).collections.some((c) => c.name === nombre);
}

/** Copia los puntos (id, vector y payload) de una colección a otra sin volver a generar embeddings. */
export async function copiarPuntos(cliente: QdrantClient, origen: string, destino: string): Promise<number> {
  let copiados = 0;
  let siguiente: string | number | Record<string, unknown> | null | undefined = undefined;
  do {
    const pagina = await cliente.scroll(origen, {
      limit: 256,
      offset: siguiente ?? undefined,
      with_payload: true,
      with_vector: true,
    });
    const puntos = pagina.points.map((p) => ({
      id: p.id,
      vector: p.vector as number[],
      payload: p.payload ?? {},
    }));
    if (puntos.length > 0) await cliente.upsert(destino, { wait: true, points: puntos });
    copiados += puntos.length;
    siguiente = pagina.next_page_offset as typeof siguiente;
  } while (siguiente !== null && siguiente !== undefined);
  return copiados;
}

/** Espera a que el optimizador termine y todos los vectores estén dentro del índice HNSW. */
export async function esperarIndexado(cliente: QdrantClient, nombre: string, timeoutMs = 120_000): Promise<number> {
  const limite = Date.now() + timeoutMs;
  while (Date.now() < limite) {
    const info = await cliente.getCollection(nombre);
    const puntos = info.points_count ?? 0;
    const indexados = info.indexed_vectors_count ?? 0;
    if (info.status === "green" && indexados >= puntos) return indexados;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`La colección "${nombre}" no terminó de indexarse en ${timeoutMs / 1000} s.`);
}

/** Recrea una colección HNSW con los umbrales ajustados, le copia los datos y espera al índice. */
export async function prepararColeccionHnsw(
  cliente: QdrantClient,
  origen: string,
  destino: string,
  dimensiones: number,
  cfg: ConfigHnsw,
): Promise<number> {
  if (await existeColeccion(cliente, destino)) await cliente.deleteCollection(destino);
  await cliente.createCollection(destino, {
    vectors: {
      size: dimensiones,
      distance: "Cosine",
      hnsw_config: { m: cfg.m, ef_construct: cfg.efConstruct, full_scan_threshold: cfg.fullScanThreshold },
    },
    optimizers_config: { indexing_threshold: cfg.indexingThreshold },
  });
  await copiarPuntos(cliente, origen, destino);
  return esperarIndexado(cliente, destino);
}

/**
 * Ajusta una colección existente para que Qdrant construya y use el índice HNSW:
 * baja `indexing_threshold` (por defecto 10000 KB, mayor que nuestros ~4000 KB) y
 * `full_scan_threshold`, fija m / ef_construct y espera a que todos los vectores estén indexados.
 * No recrea la colección ni vuelve a generar embeddings. Devuelve los vectores indexados.
 */
export async function ajustarIndice(cliente: QdrantClient, nombre: string, cfg: ConfigHnsw): Promise<number> {
  await cliente.updateCollection(nombre, {
    optimizers_config: { indexing_threshold: cfg.indexingThreshold },
    hnsw_config: { m: cfg.m, ef_construct: cfg.efConstruct, full_scan_threshold: cfg.fullScanThreshold },
  });
  return esperarIndexado(cliente, nombre);
}

/** Copia con los umbrales por defecto de Qdrant (10000 KB): demuestra que así no se crea índice. */
export async function prepararColeccionSinAjustar(
  cliente: QdrantClient,
  origen: string,
  destino: string,
  dimensiones: number,
): Promise<number> {
  if (await existeColeccion(cliente, destino)) await cliente.deleteCollection(destino);
  await cliente.createCollection(destino, { vectors: { size: dimensiones, distance: "Cosine" } });
  await copiarPuntos(cliente, origen, destino);
  const info = await cliente.getCollection(destino);
  return info.indexed_vectors_count ?? 0;
}
