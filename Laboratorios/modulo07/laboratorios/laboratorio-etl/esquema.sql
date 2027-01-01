-- Capa plata: un documento canónico por fila.
-- Es seguro ejecutarlo varias veces: IF NOT EXISTS no toca una tabla que ya existe.
CREATE TABLE IF NOT EXISTS canonical_documents (
  -- id estable que viene de fuentes.json (no el nombre del fichero ni el contenido).
  -- Al ser PRIMARY KEY, ON CONFLICT (id) sabe qué fila actualizar y nunca hay duplicados.
  id             TEXT PRIMARY KEY,
  source         TEXT        NOT NULL, -- ruta de la fuente (fuentes.json)
  title          TEXT        NOT NULL,
  text           TEXT        NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL,
  allowed_groups TEXT[]      NOT NULL,
  -- Cuándo cargó el pipeline este documento por última vez.
  ingested_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Las tablas creadas con la versión anterior solo admitían 'pdf', 'web' o 'ticket' en source.
-- IF NOT EXISTS no las modifica, así que la restricción se quita aquí (no hace nada si no existe).
ALTER TABLE canonical_documents DROP CONSTRAINT IF EXISTS canonical_documents_source_check;
