"""De punta a punta: conectores reales, bronce en una carpeta temporal y Postgres."""

import json
import shutil
from functools import partial
from pathlib import Path

import pytest

from etl.bronze import save_to_bronze
from etl.connectors import create_connectors
from etl.db import count_documents, get_document, upsert_document
from etl.pipeline import run_pipeline
from etl.sources import load_sources

ROOT = Path(__file__).resolve().parent.parent
pytestmark = pytest.mark.integration


def test_load_twice_rename_a_pdf_and_survive_the_trap(connection, tmp_path):
    shutil.copytree(ROOT / "fuentes", tmp_path / "fuentes")  # se trabaja sobre una copia
    shutil.copy(ROOT / "fuentes.json", tmp_path / "fuentes.json")

    def run():
        return run_pipeline(
            load_sources(tmp_path / "fuentes.json"),
            connectors=create_connectors(tmp_path),
            save_raw=partial(save_to_bronze, tmp_path / "bronze"),
            load=partial(upsert_document, connection),
        )

    for _ in range(2):
        report = run()
        assert len(report.loaded) == 11
        assert [(e.source_id, e.phase) for e in report.errors] == [("pdf-horario-taller", "transform")]
        assert count_documents(connection) == 11
    assert len(list((tmp_path / "bronze" / "pdf-horario-taller").iterdir())) == 2

    (tmp_path / "fuentes/pdf/manual-taller.pdf").rename(tmp_path / "fuentes/pdf/manual-v2.pdf")
    inventory = tmp_path / "fuentes.json"
    inventory.write_text(inventory.read_text().replace("manual-taller.pdf", "manual-v2.pdf"))
    assert len(run().loaded) == 11
    assert count_documents(connection) == 11
    renamed = get_document(connection, "pdf-manual-taller")
    assert renamed.source == "fuentes/pdf/manual-v2.pdf"
