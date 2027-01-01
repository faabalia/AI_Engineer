"""Un conector por tipo de fuente."""

from pathlib import Path

from etl.connectors.pdf import PdfConnector
from etl.connectors.ticket import TicketConnector
from etl.connectors.web import WebConnector
from etl.models import Connector, SourceType


def create_connectors(base_dir: Path) -> dict[SourceType, Connector]:
    return {
        SourceType.PDF: PdfConnector(base_dir),
        SourceType.WEB: WebConnector(base_dir),
        SourceType.TICKET: TicketConnector(base_dir),
    }
