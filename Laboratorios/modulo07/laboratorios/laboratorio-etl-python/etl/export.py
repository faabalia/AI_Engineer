"""Exporta un documento canónico de cada tipo a ejemplos/: python -m etl.export"""

import os
from pathlib import Path

from dotenv import load_dotenv

from etl.db import connect, get_document
from etl.models import CanonicalDocument

ROOT = Path(__file__).resolve().parent.parent
# Los más representativos: tabla partida y escaneo, listas, y datos enmascarados.
EXAMPLES = ["pdf-comisiones-ventas", "web-mantenimiento-cadena", "ticket-TK-2004"]


def to_markdown(document: CanonicalDocument) -> str:
    """Cabecera con los metadatos y después el texto."""
    header = [
        "---",
        f"id: {document.id}",
        f"source: {document.source}",
        f"title: {document.title}",
        f"updated_at: {document.updated_at.isoformat()}",
        f"allowed_groups: [{', '.join(document.allowed_groups)}]",
        "---",
    ]
    return "\n".join(header) + f"\n\n{document.text}\n"


def main() -> None:
    load_dotenv(ROOT / ".env")
    folder = ROOT / "ejemplos"
    folder.mkdir(exist_ok=True)
    with connect(os.environ["DATABASE_URL"]) as connection:
        for document_id in EXAMPLES:
            document = get_document(connection, document_id)
            if document is None:
                raise SystemExit(f"No está {document_id}: ejecuta antes python -m etl.main")
            (folder / f"{document_id}.md").write_text(to_markdown(document), encoding="utf-8")
            print(f"ejemplos/{document_id}.md")


if __name__ == "__main__":
    main()
