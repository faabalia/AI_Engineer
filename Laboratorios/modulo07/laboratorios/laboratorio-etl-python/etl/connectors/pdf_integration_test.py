"""Con Docling de verdad: tarda, porque carga los modelos."""

from pathlib import Path

import pytest

from etl.connectors.pdf import PdfConnector
from etl.sources import load_sources

ROOT = Path(__file__).resolve().parent.parent.parent
pytestmark = pytest.mark.integration


def convert(source_id: str):
    connector = PdfConnector(ROOT)
    [source] = [s for s in load_sources(ROOT / "fuentes.json") if s.id == source_id]
    return connector.transform(connector.extract(source))


def test_manual_keeps_the_order_of_two_columns():
    document = convert("pdf-manual-taller")
    assert document.title == "Manual de taller"
    assert document.text.startswith("# Manual de taller\n\n## 1.")
    positions = [document.text.index(f"## {n}.") for n in range(1, 6)]
    assert positions == sorted(positions)
    assert "Documento interno" not in document.text  # cabecera de página


def test_prices_keep_empty_cells_and_two_level_headers():
    document = convert("pdf-tarifas-taller")
    assert document.text.startswith("# Tarifas de taller\n\n## 1.")
    rows = {line.split("|")[1].strip(): [c.strip() for c in line.split("|")[2:-1]]
            for line in document.text.split("\n") if line.startswith("|")}
    assert rows["Purgado de frenos"] == ["18 €", "24 h", "", "24 h"]
    assert "Bicicleta eléctrica - Precio" in document.text
    assert rows["Cámara"] == ["CAM-07", "6 €", "No"]  # tabla sin bordes


def test_commissions_table_is_whole_and_the_scan_is_read():
    document = convert("pdf-comisiones-ventas")
    lines = document.text.split("\n")
    assert sum(line.startswith("| Código") for line in lines) == 1
    table = [i for i, line in enumerate(lines) if line.startswith("|")]
    assert len(table) == 44  # cabecera, guiones y 42 filas, seguidas
    assert table == list(range(table[0], table[0] + 44))
    assert "sube al 4 por ciento" in document.text


def test_trap_is_rejected():
    with pytest.raises(ValueError, match="No es un PDF válido"):
        convert("pdf-horario-taller")
