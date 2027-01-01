from datetime import UTC, datetime
from pathlib import Path

import pytest

from etl.connectors.web import WebConnector
from etl.models import RawDocument, Source, SourceType
from etl.sources import load_sources

ROOT = Path(__file__).resolve().parent.parent.parent
SOURCE = Source("web-a", SourceType.WEB, Path("a.html"), ("empleados",))
NOW = datetime(2027, 1, 1, tzinfo=UTC)


def transform(html: str, encoding: str = "utf-8"):
    raw = RawDocument(SOURCE, html.encode(encoding), read_at=NOW, modified_at=NOW)
    return WebConnector(ROOT).transform(raw)


def test_converts_tags_to_markdown():
    document = transform(
        "<main><h1>Título</h1><h2>Sección</h2><p>Un <strong>texto</strong>.</p>"
        "<ul><li>uno</li><li>dos</li></ul><ol><li>primero</li></ol></main>"
    )
    assert document.text == (
        "# Título\n\n## Sección\n\nUn **texto**.\n\n- uno\n- dos\n\n1. primero"
    )
    assert document.title == "Título"


def test_copies_metadata_from_the_source():
    document = transform("<main><h1>T</h1></main>")
    assert (document.id, document.source) == ("web-a", SourceType.WEB)
    assert document.allowed_groups == ("empleados",)
    assert document.updated_at == NOW


def test_drops_everything_that_is_not_the_article():
    document = transform(
        "<head><style>p{}</style></head><body><nav>Menú</nav>"
        "<main><h1>T</h1><script>alert(1)</script><aside>Publi</aside><p>cuerpo</p></main>"
        "<footer>Pie</footer></body>"
    )
    assert document.text == "# T\n\ncuerpo"


def test_uses_body_and_page_title_when_there_is_no_main_or_h1():
    document = transform("<html><head><title>Ayuda</title></head><body><p>x</p></body></html>")
    assert (document.title, document.text) == ("Ayuda", "x")


@pytest.mark.parametrize("html", ["", "<body><nav>solo menú</nav></body>", "<body><p>sin título</p></body>"])
def test_rejects_pages_without_content_or_title(html):
    with pytest.raises(ValueError):
        transform(html)


def test_rejects_a_file_that_is_not_utf8():
    with pytest.raises(UnicodeDecodeError):
        transform("<main><h1>Batería</h1></main>", encoding="latin-1")


def test_extract_fails_for_a_missing_file():
    with pytest.raises(FileNotFoundError):
        WebConnector(ROOT).extract(SOURCE)


def test_converts_the_real_pages():
    connector = WebConnector(ROOT)
    pages = [s for s in load_sources(ROOT / "fuentes.json") if s.type is SourceType.WEB]
    assert len(pages) == 3
    for source in pages:
        document = connector.transform(connector.extract(source))
        assert document.text.startswith(f"# {document.title}")
        for noise in ("Inicio", "©", "console.log", "font-family", "<"):
            assert noise not in document.text
