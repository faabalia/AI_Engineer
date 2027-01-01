"""El pipeline: procesa cada fuente y cuenta qué pasó. No sabe de qué tipo es ninguna."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass, field

from etl.models import CanonicalDocument, Connector, RawDocument, Source, SourceType


@dataclass(frozen=True)
class PipelineError:
    source_id: str
    phase: str  # "extract", "transform" o "load"
    message: str


@dataclass
class PipelineReport:
    loaded: list[CanonicalDocument] = field(default_factory=list)
    errors: list[PipelineError] = field(default_factory=list)


def run_pipeline(
    sources: list[Source],
    *,
    connectors: Mapping[SourceType, Connector],
    save_raw: Callable[[RawDocument], object],
    load: Callable[[CanonicalDocument], object],
) -> PipelineReport:
    report = PipelineReport()
    for source in sources:
        phase = "extract"
        try:
            connector = connectors[source.type]
            raw = connector.extract(source)
            save_raw(raw)  # bronce antes de transformar: si transform falla, queda el original
            phase = "transform"
            document = connector.transform(raw)
            phase = "load"
            load(document)
        except Exception as error:  # cualquier fallo se anota y se sigue con la siguiente fuente
            message = str(error) or type(error).__name__
            report.errors.append(PipelineError(source.id, phase, message))
        else:
            report.loaded.append(document)
    return report
