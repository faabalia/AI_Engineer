"""Conector de PDF, con Docling."""

from functools import cache
from io import BytesIO
from pathlib import Path

from docling.datamodel.base_models import ConversionStatus, DocumentStream, InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions, RapidOcrOptions
from docling.document_converter import DocumentConverter, PdfFormatOption
from docling_core.types.doc import DocItemLabel, DoclingDocument

from etl.connectors.pdf_markdown import merge_split_tables, promote_title
from etl.connectors.read_file import read_file
from etl.models import CanonicalDocument, RawDocument, Source

PDF_MAGIC = b"%PDF-"
HEADINGS = {DocItemLabel.TITLE, DocItemLabel.SECTION_HEADER}


@cache  # cargar los modelos cuesta segundos: una sola vez, y solo si hay algún PDF
def default_converter() -> DocumentConverter:
    options = PdfPipelineOptions()
    # El motor de OCR por defecto (PyTorch) no carga su modelo; con ONNX sí.
    options.ocr_options = RapidOcrOptions(backend="onnxruntime")
    return DocumentConverter(format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)})


def assert_is_pdf(content: bytes) -> None:
    """La extensión no dice nada: un PDF se reconoce por sus primeros bytes."""
    if not content.startswith(PDF_MAGIC):
        start = content[:20].decode("utf-8", errors="replace")
        raise ValueError(f'No es un PDF válido: no empieza por "%PDF-" (empieza por {start!r})')


def find_title(document: DoclingDocument) -> str:
    """El título es el encabezado situado más arriba en la primera página."""
    headings = [
        item for item, _ in document.iterate_items()
        if item.label in HEADINGS and item.prov and item.prov[0].page_no == 1
    ]
    if not headings:
        raise ValueError("El PDF no tiene título en la primera página")

    def height(item) -> float:
        page_height = document.pages[1].size.height
        return item.prov[0].bbox.to_bottom_left_origin(page_height).t

    return max(headings, key=height).text


class PdfConnector:
    def __init__(self, base_dir: Path, converter: DocumentConverter | None = None) -> None:
        self.base_dir = base_dir
        self.converter = converter  # los tests pueden pasar uno falso

    def extract(self, source: Source) -> RawDocument:
        return read_file(self.base_dir, source)

    def transform(self, raw: RawDocument) -> CanonicalDocument:
        assert_is_pdf(raw.content)  # antes de dárselo al parser

        converter = self.converter or default_converter()
        # Se convierten los bytes ya leídos (los mismos que van a bronze), no el fichero otra vez.
        stream = DocumentStream(name=f"{raw.source.id}.pdf", stream=BytesIO(raw.content))
        result = converter.convert(stream)
        # Docling puede devolver un documento a medias sin lanzar ninguna excepción.
        if result.status != ConversionStatus.SUCCESS:
            details = "; ".join(e.error_message for e in result.errors)
            raise ValueError(f"Conversión incompleta ({result.status.value}): {details}")

        title = find_title(result.document)
        markdown = result.document.export_to_markdown(image_placeholder="", escape_underscores=False)
        # Primero el título: si está entre las dos mitades de una tabla, impediría unirlas.
        text = merge_split_tables(promote_title(markdown, title))
        return CanonicalDocument(
            id=raw.source.id,
            source=raw.source.path.as_posix(),
            title=title,
            text=text,
            updated_at=raw.modified_at,
            allowed_groups=raw.source.allowed_groups,
        )
