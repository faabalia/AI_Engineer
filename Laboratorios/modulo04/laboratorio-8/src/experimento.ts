import type { ConfigHnsw } from "./qdrant.js";

/** Umbrales bajos para que Qdrant construya el índice con solo 1000 vectores (~4000 KB). */
export const INDEXING_THRESHOLD_KB = 100;
export const FULL_SCAN_THRESHOLD_KB = 10;

export const CONFIG_HNSW_POR_DEFECTO: ConfigHnsw = {
  m: 16,
  efConstruct: 100,
  indexingThreshold: INDEXING_THRESHOLD_KB,
  fullScanThreshold: FULL_SCAN_THRESHOLD_KB,
};
export const HNSW_EF_POR_DEFECTO = 64;

/** Del grafo más pobre al más rico: se espera que recall y memoria suban con ellos. */
export const GRID_HNSW: ConfigHnsw[] = [
  { m: 4, efConstruct: 8, indexingThreshold: INDEXING_THRESHOLD_KB, fullScanThreshold: FULL_SCAN_THRESHOLD_KB },
  { m: 8, efConstruct: 32, indexingThreshold: INDEXING_THRESHOLD_KB, fullScanThreshold: FULL_SCAN_THRESHOLD_KB },
  CONFIG_HNSW_POR_DEFECTO,
  { m: 32, efConstruct: 200, indexingThreshold: INDEXING_THRESHOLD_KB, fullScanThreshold: FULL_SCAN_THRESHOLD_KB },
];
export const GRID_HNSW_EF = [5, 16, 64, 256];
export const DIVERSIDADES = [0, 0.5, 1];
export const REPETICIONES = 5;
