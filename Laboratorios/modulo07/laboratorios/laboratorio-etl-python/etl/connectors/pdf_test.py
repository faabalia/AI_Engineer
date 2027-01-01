from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest
from docling.datamodel.base_models import ConversionStatus

from etl.connectors.pdf import PdfConnector, assert_is_pdf
from etl.models import RawDocument, Source, SourceType

NOW = datetime(2027, 1, 1, tzinfo=UTC)
SOURCE = Source("pdf-a", SourceType.PDF, Path("a.pdf"), ("empleados",))


class FakeConverter:
    def __init__(self, status=ConversionStatus.SUCCESS):
        self.status = status
        self.calls = 0

    def convert(self, stream):
        self.calls += 1
        return SimpleNamespace(status=self.status, errors=[SimpleNamespace(error_message="falló el OCR")])


def raw(content: bytes):
    return RawDocument(SOURCE, content, read_at=NOW, modified_at=NOW)


def test_accepts_the_pdf_header():
    assert_is_pdf(b"%PDF-1.4 ...")


@pytest.mark.parametrize("content", [b"", b"Horario del taller", b" %PDF-1.4"])
def test_rejects_anything_else_before_calling_the_parser(content):
    converter = FakeConverter()
    with pytest.raises(ValueError, match="No es un PDF válido"):
        PdfConnector(Path("."), converter).transform(raw(content))
    assert converter.calls == 0


def test_rejects_a_partial_conversion():
    converter = FakeConverter(ConversionStatus.PARTIAL_SUCCESS)
    with pytest.raises(ValueError, match="partial_success.*falló el OCR"):
        PdfConnector(Path("."), converter).transform(raw(b"%PDF-1.4"))
