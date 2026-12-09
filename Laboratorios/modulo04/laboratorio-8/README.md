# Laboratorio 8 — Búsqueda exacta, HNSW y MMR en Qdrant

1000 titulares de noticias (`documentos.json`, descargados con `descargar.py`), embebidos con el modelo `embed`
de la academia (1024 dimensiones) y guardados en Qdrant con distancia coseno.

## Requisitos previos

- Node 20+ y Qdrant en local (`docker run -p 6333:6333 qdrant/qdrant`, dashboard en http://localhost:6333/dashboard).
- `documentos.json` no se incluye en la entrega: genéralo antes de ingestar con `python -m pip install datasets && python descargar.py` (descarga 1000 titulares).

## Uso

```bash
cp .env.example .env     # rellena OPENAI_API_KEY
npm install
python descargar.py     # crea documentos.json
npm run ingestar         # embeddings + colección "titulares-lab8" + índice HNSW (~7 min: el proxy da 429 y se reintenta)
npm run buscar -- "inflación"   # exacta, HNSW y MMR (0, 0.5, 1) para una consulta
npm run comparar         # 24 consultas → tablas en evidencias/comparativa-*.md
npm test                 # tests unitarios (métricas, lotes, config, corpus)
```

## Requisitos → código

| Requisito | Dónde |
|---|---|
| Embeddings con `embed` + colección con coseno | `src/almacen.ts`, `src/scripts/ingestar.ts` |
| Exacta (KNN, `exact: true`, k=5) | `buscarExacta` en `src/busquedas.ts` |
| ANN con HNSW; `indexing_threshold` y `full_scan_threshold` ajustados | `ajustarIndice` en `src/qdrant.ts`, valores en `src/experimento.ts` |
| Experimentar con `m`, `ef_construct`, `hnsw_ef` | rejilla `GRID_HNSW` × `GRID_HNSW_EF` en `src/experimento.ts` |
| MMR: 5 de 50 candidatos, diversity 0 / 0.5 / 1 | `buscarMmr` en `src/busquedas.ts` |
| ≥ 20 consultas; latencia, Recall@5, diversidad | `src/consultas.ts` (24), `src/scripts/comparar.ts`, `src/metricas.ts` |

## Por qué hay que ajustar los umbrales

Por defecto `indexing_threshold` es 10000 KB. Nuestros vectores ocupan ~4000 KB (1000 × 1024 × 4 bytes),
así que Qdrant nunca construye el índice y toda búsqueda es fuerza bruta, aunque se pida `hnsw_ef`.
Se baja a 100 KB (y `full_scan_threshold` a 10 KB) para que el índice se construya y se use.
Con el índice construido, `exact: true` sigue forzando fuerza bruta en cada consulta.
La tabla incluye una fila con los umbrales por defecto (0 vectores indexados) como contraste.
