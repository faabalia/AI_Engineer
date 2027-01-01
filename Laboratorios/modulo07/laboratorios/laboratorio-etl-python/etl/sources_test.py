import json
from pathlib import Path

import pytest

from etl.models import SourceType
from etl.sources import InventoryError, load_sources, parse_sources

ROOT = Path(__file__).resolve().parent.parent


def entry(**changes):
    base = {"id": "pdf-a", "type": "pdf", "path": "fuentes/a.pdf", "allowedGroups": ["empleados"]}
    return {**base, **changes}


def parse(*entries):
    return parse_sources(json.dumps(list(entries)))


def test_parses_an_entry():
    [source] = parse(entry())
    assert source.id == "pdf-a"
    assert source.type is SourceType.PDF
    assert source.path == Path("fuentes/a.pdf")
    assert source.allowed_groups == ("empleados",)
    assert source.ticket_id is None


def test_ticket_keeps_its_ticket_id():
    [source] = parse(entry(id="t1", type="ticket", ticketId="TK-1"))
    assert source.ticket_id == "TK-1"


@pytest.mark.parametrize(
    "changes, message",
    [
        ({"id": ""}, "falta el campo 'id'"),
        ({"id": "../fuera"}, "id no válido"),
        ({"type": "word"}, "tipo desconocido"),
        ({"path": None}, "falta el campo 'path'"),
        ({"allowedGroups": []}, "allowedGroups"),
        ({"allowedGroups": "empleados"}, "allowedGroups"),
        ({"allowedGroups": [""]}, "allowedGroups"),
        ({"type": "ticket"}, "falta el campo 'ticketId'"),
    ],
)
def test_rejects_invalid_entries(changes, message):
    with pytest.raises(InventoryError, match=message):
        parse(entry(**changes))


def test_rejects_repeated_ids():
    with pytest.raises(InventoryError, match="id repetido: pdf-a"):
        parse(entry(), entry(path="fuentes/b.pdf"))


@pytest.mark.parametrize("text", ["{", '{"id": "a"}', "[1]"])
def test_rejects_malformed_files(text):
    with pytest.raises(InventoryError):
        parse_sources(text)


def test_real_inventory_is_valid_and_its_files_exist():
    sources = load_sources(ROOT / "fuentes.json")
    assert len(sources) == 12
    assert all((ROOT / source.path).is_file() for source in sources)
