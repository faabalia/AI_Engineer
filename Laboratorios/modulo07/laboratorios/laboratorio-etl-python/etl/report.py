"""Convierte el informe del pipeline en el contenido de informe.json."""

import json
from dataclasses import asdict

from etl.pipeline import PipelineReport


def report_to_json(report: PipelineReport) -> str:
    data = {
        "total": len(report.loaded) + len(report.errors),
        "loaded_count": len(report.loaded),
        "error_count": len(report.errors),
        # Sin el texto: el informe dice qué se cargó, el contenido está en la base.
        "loaded": [{"id": d.id, "source": d.source, "title": d.title} for d in report.loaded],
        "errors": [asdict(error) for error in report.errors],
    }
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"
