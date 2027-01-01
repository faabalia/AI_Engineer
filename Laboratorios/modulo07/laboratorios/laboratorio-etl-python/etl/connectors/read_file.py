"""La lectura de un fichero, común a los tres conectores."""

from datetime import UTC, datetime
from pathlib import Path

from etl.models import RawDocument, Source


def read_file(base_dir: Path, source: Source) -> RawDocument:
    path = base_dir / source.path
    return RawDocument(
        source=source,
        content=path.read_bytes(),
        read_at=datetime.now(UTC),
        modified_at=datetime.fromtimestamp(path.stat().st_mtime, UTC),
    )
