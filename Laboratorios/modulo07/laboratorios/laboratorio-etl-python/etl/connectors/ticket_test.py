import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from etl.connectors.ticket import TicketConnector
from etl.models import RawDocument, Source, SourceType
from etl.sources import load_sources

ROOT = Path(__file__).resolve().parent.parent.parent
NOW = datetime(2027, 1, 1, tzinfo=UTC)
TICKET = {
    "id": "TK-1",
    "product": "Casco",
    "status": "open",
    "updatedAt": "2026-12-02T09:05:00Z",
    "messages": [
        {"author": "Ana Prueba", "text": "Soy Ana,\n612 345 678"},
        {"author": "Soporte", "text": "Hola, Ana."},
    ],
}


def source(ticket_id="TK-1"):
    return Source("ticket-TK-1", SourceType.TICKET, Path("t.json"), ("empleados",), ticket_id)


def transform(ticket):
    raw = RawDocument(source(), json.dumps(ticket).encode(), read_at=NOW, modified_at=NOW)
    return TicketConnector(ROOT).transform(raw)


def test_builds_one_document_with_all_messages_masked():
    document = transform(TICKET)
    assert document.title == "Ticket TK-1 · Casco"
    assert document.text == (
        "# Ticket TK-1 · Casco\n\n- Producto: Casco\n- Estado: open\n\n## Conversación\n\n"
        "**[cliente]:** Soy [cliente],\n[teléfono]\n\n**Soporte:** Hola, [cliente]."
    )
    assert document.updated_at == datetime(2026, 12, 2, 9, 5, tzinfo=UTC)


@pytest.mark.parametrize("changes", [{"messages": []}, {"updatedAt": "ayer"}])
def test_rejects_invalid_tickets(changes):
    with pytest.raises(ValueError):
        transform({**TICKET, **changes})


def test_rejects_a_ticket_with_missing_fields():
    with pytest.raises(ValueError, match="faltan campos: status"):
        transform({k: v for k, v in TICKET.items() if k != "status"})


def test_extract_keeps_only_its_own_ticket(tmp_path):
    (tmp_path / "t.json").write_text(json.dumps([{**TICKET, "id": "TK-0"}, TICKET]))
    raw = TicketConnector(tmp_path).extract(source())
    assert json.loads(raw.content) == TICKET


def test_extract_fails_if_the_ticket_does_not_exist(tmp_path):
    (tmp_path / "t.json").write_text("[]")
    with pytest.raises(ValueError, match="No existe el ticket TK-1"):
        TicketConnector(tmp_path).extract(source())


def real_documents():
    connector = TicketConnector(ROOT)
    sources = load_sources(ROOT / "fuentes.json")
    return {s.ticket_id: connector.transform(connector.extract(s))
            for s in sources if s.type is SourceType.TICKET}


def test_real_tickets_leak_no_client_names_or_phones():
    documents = real_documents()
    assert len(documents) == 5
    text = "\n".join(d.title + d.text for d in documents.values())
    for secret in ("Nerea", "Quintanilla", "Iván", "Berrocal", "Lucía", "Olmo", "Óscar",
                   "Villalba", "Rosa", "Iturbe", "345 678", "699", "911.", "654987321",
                   "(655)", "600 00"):
        assert secret not in text
    assert "20261215" in documents["TK-2005"].text
    assert "31 €" in documents["TK-2005"].text


def test_known_limit_a_third_party_name_is_not_detected():
    assert "Marta" in real_documents()["TK-2004"].text
