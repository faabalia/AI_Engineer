"""Lee y valida el inventario de fuentes (fuentes.json)."""

import json
import re
from pathlib import Path

from etl.models import Source, SourceType

# El id se usará como nombre de carpeta en bronze/: sin barras ni puntos.
VALID_ID = re.compile(r"[A-Za-z0-9_-]+")


class InventoryError(ValueError):
    """fuentes.json está mal escrito: no se puede saber qué procesar."""


def parse_sources(text: str) -> list[Source]:
    try:
        entries = json.loads(text)
    except json.JSONDecodeError as error:
        raise InventoryError(f"fuentes.json no es JSON válido: {error}") from error
    if not isinstance(entries, list):
        raise InventoryError("fuentes.json debe contener una lista")

    sources = [_parse_entry(entry, position) for position, entry in enumerate(entries, 1)]

    seen: set[str] = set()
    for source in sources:
        if source.id in seen:
            raise InventoryError(f"id repetido: {source.id}")
        seen.add(source.id)
    return sources


def load_sources(path: Path) -> list[Source]:
    return parse_sources(path.read_text(encoding="utf-8"))


def _parse_entry(entry: object, position: int) -> Source:
    where = f"entrada {position}"
    if not isinstance(entry, dict):
        raise InventoryError(f"{where}: debe ser un objeto")

    source_id = _required_text(entry, "id", where)
    if not VALID_ID.fullmatch(source_id):
        raise InventoryError(f"{where}: id no válido: {source_id!r}")
    where = f"fuente {source_id}"

    type_name = _required_text(entry, "type", where)
    if type_name not in SourceType:
        raise InventoryError(f"{where}: tipo desconocido: {type_name!r}")
    source_type = SourceType(type_name)

    groups = entry.get("allowedGroups")
    if not isinstance(groups, list) or not groups or not all(_is_text(g) for g in groups):
        raise InventoryError(f"{where}: allowedGroups debe ser una lista de textos no vacía")

    return Source(
        id=source_id,
        type=source_type,
        path=Path(_required_text(entry, "path", where)),
        allowed_groups=tuple(groups),
        ticket_id=_required_text(entry, "ticketId", where) if source_type is SourceType.TICKET else None,
    )


def _is_text(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


def _required_text(entry: dict, key: str, where: str) -> str:
    value = entry.get(key)
    if not _is_text(value):
        raise InventoryError(f"{where}: falta el campo {key!r}")
    return value
