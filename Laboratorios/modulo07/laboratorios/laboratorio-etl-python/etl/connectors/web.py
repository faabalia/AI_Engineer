"""Conector de páginas HTML."""

import re
from pathlib import Path

from bs4 import BeautifulSoup
from markdownify import markdownify

from etl.connectors.read_file import read_file
from etl.models import CanonicalDocument, RawDocument, Source

# Partes de una página que no son el artículo.
NOISE = ["script", "style", "noscript", "nav", "footer", "aside"]


class WebConnector:
    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir

    def extract(self, source: Source) -> RawDocument:
        return read_file(self.base_dir, source)

    def transform(self, raw: RawDocument) -> CanonicalDocument:
        # utf-8 estricto: mejor fallar que guardar acentos rotos.
        soup = BeautifulSoup(raw.content.decode("utf-8"), "html.parser")
        for tag in soup(NOISE):
            tag.decompose()

        content = soup.find("main") or soup.body
        if content is None or not content.get_text(strip=True):
            raise ValueError("La página no tiene contenido")

        heading = content.find("h1") or soup.title
        title = heading.get_text(" ", strip=True) if heading else ""
        if not title:
            raise ValueError("La página no tiene título (<h1> ni <title>)")

        text = markdownify(str(content), heading_style="ATX", bullets="-")
        return CanonicalDocument(
            id=raw.source.id,
            source=raw.source.path.as_posix(),
            title=title,
            text=re.sub(r"\n{3,}", "\n\n", text).strip(),
            updated_at=raw.modified_at,
            allowed_groups=raw.source.allowed_groups,
        )
