from dataclasses import replace
from datetime import UTC, datetime

import psycopg
import pytest

from etl.db import apply_schema, count_documents, get_document, upsert_document
from etl.models import CanonicalDocument

pytestmark = pytest.mark.integration

DOCUMENT = CanonicalDocument(
    id="pdf-a",
    source="fuentes/pdf/a.pdf",
    title="O'Brien",
    text="# Título\n\n'; DROP TABLE canonical_documents; --",
    updated_at=datetime(2027, 1, 1, tzinfo=UTC),
    allowed_groups=("empleados", "clientes"),
)


def test_schema_can_be_applied_twice(connection):
    upsert_document(connection, DOCUMENT)
    apply_schema(connection)
    assert count_documents(connection) == 1


def test_stores_the_document_exactly(connection):
    upsert_document(connection, DOCUMENT)
    assert get_document(connection, "pdf-a") == DOCUMENT
    assert get_document(connection, "no-existe") is None


def test_loading_twice_does_not_duplicate(connection):
    upsert_document(connection, DOCUMENT)
    upsert_document(connection, DOCUMENT)
    assert count_documents(connection) == 1


def test_same_id_updates_every_field(connection):
    upsert_document(connection, DOCUMENT)
    changed = replace(DOCUMENT, source="fuentes/pdf/b.pdf", title="Nuevo", text="otro", allowed_groups=("directivos",),
                      updated_at=datetime(2027, 2, 1, tzinfo=UTC))
    upsert_document(connection, changed)
    assert get_document(connection, "pdf-a") == changed
    assert count_documents(connection) == 1


def test_updates_a_table_that_only_allowed_the_type_as_source(connection):
    connection.execute(
        "ALTER TABLE canonical_documents ADD CONSTRAINT canonical_documents_source_check "
        "CHECK (source IN ('pdf', 'web', 'ticket'))"
    )
    with pytest.raises(psycopg.errors.CheckViolation):
        upsert_document(connection, DOCUMENT)
    apply_schema(connection)
    upsert_document(connection, DOCUMENT)
    assert get_document(connection, "pdf-a") == DOCUMENT


def test_a_rejected_document_does_not_break_the_connection(connection):
    with pytest.raises(psycopg.DataError):
        upsert_document(connection, replace(DOCUMENT, text="con \x00 nulo"))
    upsert_document(connection, DOCUMENT)
    assert count_documents(connection) == 1
