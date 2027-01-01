"""Capa plata: los documentos canónicos en Postgres."""

from pathlib import Path

import psycopg
from psycopg.rows import dict_row

from etl.models import CanonicalDocument, SourceType

SCHEMA_FILE = Path(__file__).resolve().parent.parent / "esquema.sql"

# Un INSERT que, si el id ya existe, actualiza esa fila. EXCLUDED es la fila que se quería insertar.
UPSERT = """
INSERT INTO canonical_documents (id, source, title, text, updated_at, allowed_groups)
VALUES (%(id)s, %(source)s, %(title)s, %(text)s, %(updated_at)s, %(allowed_groups)s)
ON CONFLICT (id) DO UPDATE SET
  source         = EXCLUDED.source,
  title          = EXCLUDED.title,
  text           = EXCLUDED.text,
  updated_at     = EXCLUDED.updated_at,
  allowed_groups = EXCLUDED.allowed_groups,
  ingested_at    = now()
"""


def connect(url: str) -> psycopg.Connection:
    # autocommit: cada documento se confirma solo; un fallo no arrastra a los demás.
    return psycopg.connect(url, autocommit=True)


def apply_schema(connection: psycopg.Connection) -> None:
    connection.execute(SCHEMA_FILE.read_text(encoding="utf-8"))


def upsert_document(connection: psycopg.Connection, document: CanonicalDocument) -> None:
    # Los valores van como parámetros, nunca pegados al texto del SQL.
    connection.execute(UPSERT, {
        "id": document.id,
        "source": document.source.value,
        "title": document.title,
        "text": document.text,
        "updated_at": document.updated_at,
        "allowed_groups": list(document.allowed_groups),
    })


def count_documents(connection: psycopg.Connection) -> int:
    return connection.execute("SELECT count(*) FROM canonical_documents").fetchone()[0]


def get_document(connection: psycopg.Connection, document_id: str) -> CanonicalDocument | None:
    with connection.cursor(row_factory=dict_row) as cursor:
        row = cursor.execute(
            "SELECT id, source, title, text, updated_at, allowed_groups "
            "FROM canonical_documents WHERE id = %s",
            (document_id,),
        ).fetchone()
    if row is None:
        return None
    row["source"] = SourceType(row["source"])
    row["allowed_groups"] = tuple(row["allowed_groups"])
    return CanonicalDocument(**row)
