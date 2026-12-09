import type { QdrantClient } from "@qdrant/js-client-rest";

export interface Resultado {
  id: string | number;
  /** Similitud coseno con la consulta (Qdrant: más alto = más parecido). */
  score: number;
  texto: string;
  categoria: string;
  vector: number[];
}

export const K = 5;
export const CANDIDATOS_MMR = 50;

type Punto = {
  id: string | number;
  score?: number;
  payload?: Record<string, unknown> | null;
  vector?: unknown;
};

function aResultado(p: Punto): Resultado {
  const meta = (p.payload?.metadata ?? {}) as Record<string, unknown>;
  return {
    id: p.id,
    score: p.score ?? NaN,
    texto: String(p.payload?.content ?? ""),
    categoria: String(meta.categoria ?? ""),
    vector: p.vector as number[],
  };
}

async function consultar(
  cliente: QdrantClient,
  coleccion: string,
  consulta: unknown,
  params?: { exact?: boolean; hnsw_ef?: number },
): Promise<Resultado[]> {
  const respuesta = await cliente.query(coleccion, {
    query: consulta as number[],
    limit: K,
    with_payload: true,
    with_vector: true,
    ...(params ? { params } : {}),
  });
  return respuesta.points.map(aResultado);
}

/** KNN exacto: compara contra todos los vectores (fuerza bruta). */
export function buscarExacta(cliente: QdrantClient, coleccion: string, vector: number[]): Promise<Resultado[]> {
  return consultar(cliente, coleccion, vector, { exact: true });
}

/** ANN: recorre el grafo HNSW con `hnsw_ef` candidatos. */
export function buscarAproximada(
  cliente: QdrantClient,
  coleccion: string,
  vector: number[],
  hnswEf: number,
): Promise<Resultado[]> {
  return consultar(cliente, coleccion, vector, { exact: false, hnsw_ef: hnswEf });
}

/**
 * MMR nativo de Qdrant: toma `CANDIDATOS_MMR` candidatos y reordena 5 equilibrando
 * relevancia y diversidad (diversity 0 = solo relevancia, 1 = solo diversidad).
 */
export function buscarMmr(
  cliente: QdrantClient,
  coleccion: string,
  vector: number[],
  diversity: number,
): Promise<Resultado[]> {
  return consultar(cliente, coleccion, { nearest: vector, mmr: { diversity, candidates_limit: CANDIDATOS_MMR } });
}
