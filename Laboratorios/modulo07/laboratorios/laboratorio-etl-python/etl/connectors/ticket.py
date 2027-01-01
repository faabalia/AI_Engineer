"""Conector de tickets de soporte: un ticket con todos sus mensajes es un documento."""

import json
from dataclasses import replace
from datetime import datetime
from pathlib import Path

from etl.connectors.read_file import read_file
from etl.models import CanonicalDocument, RawDocument, Source
from etl.pii import mask_personal_data

AGENT = "Soporte"  # cualquier otro autor es un cliente


class TicketConnector:
    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir

    def extract(self, source: Source) -> RawDocument:
        """Lee el fichero y se queda solo con el ticket de esta fuente."""
        raw = read_file(self.base_dir, source)
        for ticket in json.loads(raw.content):
            if ticket.get("id") == source.ticket_id:
                content = json.dumps(ticket, ensure_ascii=False, indent=2).encode("utf-8")
                return replace(raw, content=content)
        raise ValueError(f"No existe el ticket {source.ticket_id} en {source.path}")

    def transform(self, raw: RawDocument) -> CanonicalDocument:
        ticket = json.loads(raw.content)
        missing = {"id", "product", "status", "updatedAt", "messages"} - ticket.keys()
        if missing:
            raise ValueError(f"Al ticket le faltan campos: {', '.join(sorted(missing))}")
        if not ticket["messages"]:
            raise ValueError("El ticket no tiene mensajes")

        names = [m["author"] for m in ticket["messages"] if m["author"] != AGENT]

        # Se enmascara campo a campo, ya interpretado el JSON, nunca sobre el texto en bruto.
        def clean(value: str) -> str:
            return mask_personal_data(value, names)

        title = clean(f"Ticket {ticket['id']} · {ticket['product']}")
        lines = [f"# {title}", "", f"- Producto: {clean(ticket['product'])}",
                 f"- Estado: {ticket['status']}", "", "## Conversación"]
        for message in ticket["messages"]:
            author = AGENT if message["author"] == AGENT else clean(message["author"])
            lines += ["", f"**{author}:** {clean(message['text'])}"]

        return CanonicalDocument(
            id=raw.source.id,
            source=raw.source.path.as_posix(),
            title=title,
            text="\n".join(lines),
            updated_at=datetime.fromisoformat(ticket["updatedAt"]),
            allowed_groups=raw.source.allowed_groups,
        )
