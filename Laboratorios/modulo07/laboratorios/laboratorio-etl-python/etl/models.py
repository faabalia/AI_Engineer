"""Los tipos que comparten todas las piezas del pipeline."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from pathlib import Path
from typing import Protocol


class SourceType(StrEnum):
    PDF = "pdf"
    WEB = "web"
    TICKET = "ticket"


@dataclass(frozen=True)
class Source:
    """Una entrada del inventario (fuentes.json)."""

    id: str
    type: SourceType
    path: Path
    allowed_groups: tuple[str, ...]
    ticket_id: str | None = None  # solo para los tickets


@dataclass(frozen=True)
class RawDocument:
    """Lo que devuelve extract(): la fuente leída, todavía sin interpretar."""

    source: Source
    content: bytes  # en bruto, tal cual irá a bronze/
    read_at: datetime  # cuándo se leyó
    modified_at: datetime  # fecha de modificación del fichero


@dataclass(frozen=True)
class CanonicalDocument:
    """El formato común en el que acaban todas las fuentes."""

    id: str
    source: str  # ruta de la fuente; cambia si el fichero se renombra
    title: str
    text: str  # Markdown
    updated_at: datetime
    allowed_groups: tuple[str, ...]


class Connector(Protocol):
    """La interfaz de los tres conectores. El pipeline solo conoce esto."""

    def extract(self, source: Source) -> RawDocument: ...

    def transform(self, raw: RawDocument) -> CanonicalDocument: ...
