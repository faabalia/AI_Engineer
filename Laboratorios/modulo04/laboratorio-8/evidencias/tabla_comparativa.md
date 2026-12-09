# Tabla comparativa de configuraciones (laboratorio 8)

Corpus: 1000 titulares · modelo `embed` (1024 dim) · distancia Cosine · 24 consultas · k = 5.
Fuente: `comparativa-2026-12-06T08-20-23.md` (salida de `npm run comparar`).
Latencia = media de 5 repeticiones por consulta, cliente → Qdrant local.

## 1. Exacta frente a HNSW

Cada celda: **Recall@5 / latencia media (ms)**. Recall@5 = proporción de los 5 resultados del KNN exacto que HNSW también devuelve.

| m | ef_construct | hnsw_ef = 5 | hnsw_ef = 16 | hnsw_ef = 64 | hnsw_ef = 256 |
|---|---|---|---|---|---|
| 4 | 8 | 0.708 / 2.29 | 0.867 / 2.58 | 0.975 / 2.70 | 1.000 / 2.18 |
| 8 | 32 | 0.917 / 2.36 | 0.983 / 1.92 | 1.000 / 2.14 | 1.000 / 2.18 |
| 16 | 100 | 0.908 / 2.39 | 0.975 / 2.30 | 1.000 / 2.27 | 1.000 / 2.50 |
| 32 | 200 | 0.942 / 1.71 | 1.000 / 2.26 | 1.000 / 2.74 | 1.000 / 2.86 |

Referencias:

| Búsqueda | Vectores indexados | Latencia (ms) | Recall@5 |
|---|---|---|---|
| KNN exacto (`exact: true`) | – | 2.76 | 1.000 (por definición) |
| HNSW con umbrales por defecto (`indexing_threshold=10000`) | 0 | 1.73 | 1.000 (no hay índice: es fuerza bruta) |
| HNSW colección principal ajustada (m=16, ef_construct=100, hnsw_ef=64) | 1000 | 1.94 | 1.000 |

## 2. MMR (5 resultados de 50 candidatos)

Relevancia = coseno medio con la consulta. Similitud media entre resultados = coseno medio entre los 5 documentos devueltos (más baja = más diversos).

| Búsqueda | diversity | Latencia (ms) | Relevancia media | Similitud media entre resultados |
|---|---|---|---|---|
| KNN exacto (sin MMR) | – | 2.76 | 0.306 | 0.206 |
| MMR | 0 | 2.60 | 0.306 | 0.206 |
| MMR | 0.5 | 2.07 | 0.260 | 0.096 |
| MMR | 1 | 2.94 | 0.208 | 0.063 |

## Lectura rápida

- `hnsw_ef` es el parámetro que más mueve el recall: con 64 o más, todas las configuraciones con m ≥ 8 alcanzan 1.000.
- Un grafo pobre (m=4, ef_construct=8) solo llega a 0.71 con hnsw_ef=5 y necesita hnsw_ef=256 para recuperar el 1.000.
- La latencia es de 2-3 ms en todos los casos; con 1000 vectores en local las diferencias son ruido y HNSW no es más rápido que la fuerza bruta.
- MMR con diversity=0 coincide con el KNN; subir diversity baja la similitud entre resultados (0.206 → 0.063) a costa de relevancia (0.306 → 0.208).
