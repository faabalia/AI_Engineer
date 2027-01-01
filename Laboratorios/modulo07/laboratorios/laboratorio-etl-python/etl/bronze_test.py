from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from etl.bronze import save_to_bronze
from etl.models import RawDocument, Source, SourceType

NOW = datetime(2027, 1, 1, 10, 30, 5, 123, tzinfo=UTC)
SOURCE = Source("pdf-a", SourceType.PDF, Path("fuentes/otro-nombre.pdf"), ("empleados",))


def raw(content: bytes, read_at=NOW):
    return RawDocument(SOURCE, content, read_at=read_at, modified_at=NOW)


def test_saves_the_exact_bytes_under_the_id_and_read_date(tmp_path):
    path = save_to_bronze(tmp_path, raw(b"\x00\xff"))
    assert path == tmp_path / "pdf-a" / "20270101T103005000123Z.pdf"
    assert path.read_bytes() == b"\x00\xff"


def test_each_read_is_kept(tmp_path):
    save_to_bronze(tmp_path, raw(b"uno"))
    save_to_bronze(tmp_path, raw(b"dos", NOW + timedelta(seconds=1)))
    assert len(list((tmp_path / "pdf-a").iterdir())) == 2


def test_never_overwrites(tmp_path):
    path = save_to_bronze(tmp_path, raw(b"uno"))
    with pytest.raises(FileExistsError):
        save_to_bronze(tmp_path, raw(b"dos"))
    assert path.read_bytes() == b"uno"
