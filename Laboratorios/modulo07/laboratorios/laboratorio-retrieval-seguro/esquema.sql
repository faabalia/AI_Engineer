CREATE EXTENSION IF NOT EXISTS vector;

-- Capa plata: un documento canónico por contenido distinto.
CREATE TABLE IF NOT EXISTS canonical_documents (
  id             text PRIMARY KEY,
  source         text NOT NULL,
  title          text NOT NULL,
  text           text NOT NULL,
  updated_at     timestamptz NOT NULL,
  allowed_groups text[] NOT NULL,
  fingerprint    text NOT NULL,
  -- Se comprueba al final de la transacción: así dos documentos pueden
  -- intercambiar su contenido en una misma ingesta sin chocar a medias.
  CONSTRAINT canonical_documents_fingerprint_key
    UNIQUE (fingerprint) DEFERRABLE INITIALLY DEFERRED
);

-- Capa oro: un chunk por sección, con su embedding.
CREATE TABLE IF NOT EXISTS chunks (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Al borrar un documento canónico se borran sus chunks.
  canonical_id   text NOT NULL REFERENCES canonical_documents (id) ON DELETE CASCADE,
  section        text NOT NULL,
  chunk_text     text NOT NULL,
  -- Sin dimensión fija: la marca el modelo de MODELO_EMBEDDING.
  embedding      vector NOT NULL,
  allowed_groups text[] NOT NULL,
  -- La calcula Postgres a partir de chunk_text; nunca se escribe a mano.
  tsv            tsvector GENERATED ALWAYS AS (to_tsvector('spanish', chunk_text)) STORED
);

CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_canonical_id_idx ON chunks (canonical_id);
