-- Esquema del laboratorio de retrieval. Se puede ejecutar varias veces sin error (IF NOT EXISTS).

CREATE EXTENSION IF NOT EXISTS vector;

-- Un chunk por fila (un documento = un chunk).
--   embedding : 1024 = dimensión que devuelve el modelo "embed".
--   tsv       : columna generada para la búsqueda por palabras clave. Postgres la
--               recalcula solo al insertar o actualizar; 'spanish' pasa a minúsculas,
--               quita signos y reduce cada palabra a su raíz.
CREATE TABLE IF NOT EXISTS chunks (
  id         integer PRIMARY KEY,
  titulo     text NOT NULL,
  fecha      text NOT NULL,
  texto      text NOT NULL,
  embedding  vector(1024) NOT NULL,
  tsv        tsvector GENERATED ALWAYS AS (to_tsvector('spanish', titulo || ' ' || texto)) STORED
);

-- Búsqueda densa aproximada (distancia coseno).
CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw
  ON chunks USING hnsw (embedding vector_cosine_ops);

-- Búsqueda por palabras clave.
CREATE INDEX IF NOT EXISTS chunks_tsv_gin
  ON chunks USING gin (tsv);
