"""Punto de entrada: python -m etl.main"""

import os
from functools import partial
from pathlib import Path

from dotenv import load_dotenv

from etl.bronze import save_to_bronze
from etl.connectors import create_connectors
from etl.db import apply_schema, connect, count_documents, upsert_document
from etl.pipeline import run_pipeline
from etl.report import report_to_json
from etl.sources import load_sources

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    load_dotenv(ROOT / ".env")
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("Falta DATABASE_URL: copia .env.example a .env")

    sources = load_sources(ROOT / "fuentes.json")
    with connect(url) as connection:
        apply_schema(connection)
        report = run_pipeline(
            sources,
            connectors=create_connectors(ROOT),
            save_raw=partial(save_to_bronze, ROOT / "bronze"),
            load=partial(upsert_document, connection),
        )
        rows = count_documents(connection)

    (ROOT / "informe.json").write_text(report_to_json(report), encoding="utf-8")
    print(f"Cargados: {len(report.loaded)}  Errores: {len(report.errors)}  Filas en la tabla: {rows}")
    for error in report.errors:
        print(f"  {error.source_id} [{error.phase}]: {error.message}")


if __name__ == "__main__":
    main()
