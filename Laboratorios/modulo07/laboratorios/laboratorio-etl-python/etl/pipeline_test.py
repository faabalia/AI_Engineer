import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from etl.models import CanonicalDocument, RawDocument, Source, SourceType
from etl.pipeline import PipelineError, run_pipeline
from etl.report import report_to_json

NOW = datetime(2027, 1, 1, tzinfo=UTC)
SOURCES = [Source(i, SourceType.WEB, Path(f"{i}.html"), ("empleados",)) for i in ("a", "b", "c")]


def document(source):
    return CanonicalDocument(source.id, source.path.as_posix(), "T", "texto", NOW, source.allowed_groups)


def run(fail_at: str | None = None):
    """Ejecuta el pipeline haciendo fallar la fuente "b" en el punto indicado."""
    events = []

    def step(name, source_id):
        if source_id == "b" and name == fail_at:
            raise ValueError(f"falla {name}")
        events.append((name, source_id))

    class FakeConnector:
        def extract(self, source):
            step("extract", source.id)
            return RawDocument(source, b"", NOW, NOW)

        def transform(self, raw):
            step("transform", raw.source.id)
            return document(raw.source)

    report = run_pipeline(
        SOURCES,
        connectors={SourceType.WEB: FakeConnector()},
        save_raw=lambda raw: step("bronze", raw.source.id),
        load=lambda doc: step("load", doc.id),
    )
    return report, events


def test_runs_the_phases_in_order():
    report, events = run()
    assert [name for name, i in events if i == "a"] == ["extract", "bronze", "transform", "load"]
    assert [d.id for d in report.loaded] == ["a", "b", "c"]
    assert report.errors == []


@pytest.mark.parametrize(
    "fail_at, phase",
    [("extract", "extract"), ("bronze", "extract"), ("transform", "transform"), ("load", "load")],
)
def test_records_the_phase_and_goes_on(fail_at, phase):
    report, _ = run(fail_at)
    assert report.errors == [PipelineError("b", phase, f"falla {fail_at}")]
    assert [d.id for d in report.loaded] == ["a", "c"]


def test_report_as_json():
    data = json.loads(report_to_json(run("load")[0]))
    assert (data["total"], data["loaded_count"], data["error_count"]) == (3, 2, 1)
    assert data["loaded"][0] == {"id": "a", "source": "a.html", "title": "T"}
    assert data["errors"] == [{"source_id": "b", "phase": "load", "message": "falla load"}]
