"""Fixtures compartidas por los tests."""

import os
import uuid
from pathlib import Path

import pytest
from dotenv import load_dotenv
from psycopg import sql

from etl.db import apply_schema, connect


@pytest.fixture
def connection():
    """Una conexión dentro de un esquema temporal: los tests no tocan la tabla real."""
    load_dotenv(Path(__file__).parent / ".env")
    schema = sql.Identifier(f"test_{uuid.uuid4().hex}")
    with connect(os.environ["DATABASE_URL"]) as conn:
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(schema))
        try:
            conn.execute(sql.SQL("SET search_path TO {}").format(schema))
            apply_schema(conn)
            yield conn
        finally:
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(schema))
