-- Esquema para pgvector. Se puede ejecutar varias veces sin error (IF NOT EXISTS).

-- Activa la extensión que añade el tipo "vector" y los operadores de distancia.
CREATE EXTENSION IF NOT EXISTS vector;

-- Un chunk por fila.
--   id         : el id del documento (clave primaria, permite el upsert)
--   contenido  : el texto del documento
--   metadatos  : titulo, fuente y fecha en JSON (jsonb se puede filtrar e indexar)
--   embedding  : el vector. 1024 = dimensión que devuelve el modelo "embed".
--                Si no coincide con la del modelo, pgvector rechaza la fila.
CREATE TABLE IF NOT EXISTS chunks (
  id         integer PRIMARY KEY,
  contenido  text NOT NULL,
  metadatos  jsonb NOT NULL,
  embedding  vector(1024) NOT NULL
);

-- Índice HNSW para búsqueda aproximada rápida de vecinos más cercanos.
-- vector_cosine_ops lo prepara para el operador <=> (distancia coseno).
CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw
  ON chunks USING hnsw (embedding vector_cosine_ops);
