from datetime import UTC, datetime

from etl.export import to_markdown
from etl.models import CanonicalDocument, SourceType


def test_writes_metadata_and_text():
    document = CanonicalDocument("a", SourceType.WEB, "T", "# T", datetime(2027, 1, 1, tzinfo=UTC),
                                 ("empleados", "clientes"))
    assert to_markdown(document) == (
        "---\nid: a\nsource: web\ntitle: T\nupdated_at: 2027-01-01T00:00:00+00:00\n"
        "allowed_groups: [empleados, clientes]\n---\n\n# T\n"
    )
