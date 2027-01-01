"""Genera los PDF inventados de la tienda de bicis "Pedalumbre" y el fichero trampa.

Cada PDF tiene una dificultad distinta, para que usar Docling esté justificado:
  manual-taller.pdf      dos columnas, viñetas, cabecera y pie repetidos
  tarifas-taller.pdf     cabecera de dos niveles, celdas combinadas y vacías, tabla sin bordes
  comisiones-ventas.pdf  tabla partida entre dos páginas y un anexo escaneado (solo imagen)
"""

from io import BytesIO
from pathlib import Path

import reportlab
from PIL import Image as PILImage
from PIL import ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    BaseDocTemplate, Frame, Image, ListFlowable, PageBreak, PageTemplate,
    Paragraph, Spacer, Table, TableStyle,
)

OUT = Path(__file__).resolve().parent.parent / "fuentes" / "pdf"
STYLES = getSampleStyleSheet()
GRID = [
    ("GRID", (0, 0), (-1, -1), 0.5, colors.black),
    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
]


def h1(text):
    return Paragraph(text, STYLES["Title"])


def h2(text):
    return Paragraph(text, STYLES["Heading2"])


def p(text):
    return Paragraph(text, STYLES["BodyText"])


def bullets(*items):
    return ListFlowable([p(i) for i in items], bulletType="bullet")


def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.drawString(50, A4[1] - 30, "Pedalumbre · Documento interno")
    canvas.drawRightString(A4[0] - 50, 30, f"Página {doc.page}")
    canvas.restoreState()


def build(name, story, columns=1):
    # invariant=1 hace que el PDF salga idéntico en cada ejecución (sin fecha de creación).
    doc = BaseDocTemplate(str(OUT / name), pagesize=A4, invariant=1)
    margin, gap = 50, 24
    width = (A4[0] - 2 * margin - gap * (columns - 1)) / columns
    frames = [
        Frame(margin + i * (width + gap), 50, width, A4[1] - 100)
        for i in range(columns)
    ]
    doc.addPageTemplates(PageTemplate(frames=frames, onPage=header_footer))
    doc.build(story)


def manual_taller():
    sections = [
        ("1. Recepción de la bicicleta",
         "Toda bicicleta que entra en el taller se registra con su número de bastidor y una "
         "fotografía de su estado. El mecánico anota los daños visibles delante del cliente "
         "antes de aceptar el encargo.",
         ["Comprobar el número de bastidor", "Fotografiar ambos lados", "Anotar accesorios entregados"]),
        ("2. Diagnóstico",
         "El diagnóstico se hace en el soporte de trabajo y nunca con la bicicleta en el suelo. "
         "Si aparece una avería no prevista se llama al cliente antes de repararla.",
         ["Revisar holguras de dirección", "Medir el desgaste de la cadena", "Probar ambos frenos"]),
        ("3. Seguridad en el taller",
         "Las gafas de protección son obligatorias al usar aire comprimido. Las baterías de las "
         "bicicletas eléctricas se retiran y se guardan en el armario ignífugo.",
         ["No cargar baterías dañadas", "Recoger aceites en su bidón", "Mantener libre la salida"]),
        ("4. Prueba final",
         "Ninguna bicicleta se entrega sin una prueba de al menos cinco minutos. El mecánico "
         "firma la orden de trabajo cuando los frenos y los cambios responden bien.",
         ["Probar en subida", "Revisar el par de apriete de la potencia", "Limpiar cuadro y llantas"]),
        ("5. Entrega al cliente",
         "Al entregar se explica qué se ha hecho, qué piezas se han sustituido y cuándo conviene "
         "la próxima revisión. Las piezas retiradas se ofrecen al cliente.",
         ["Entregar la factura", "Devolver las piezas retiradas", "Agendar la siguiente revisión"]),
    ]
    story = [h1("Manual de taller")]
    for title, body, items in sections:
        story += [h2(title), p(body), p(body.split(". ")[0] + ". Este paso queda registrado en la orden de trabajo."),
                  bullets(*items), Spacer(1, 6)]
    build("manual-taller.pdf", story, columns=2)


def tarifas_taller():
    main = Table(
        [
            ["Servicio", "Bicicleta convencional", "", "Bicicleta eléctrica", ""],
            ["", "Precio", "Plazo", "Precio", "Plazo"],
            ["Revisión básica", "25 €", "24 h", "35 €", "48 h"],
            [p("Revisión completa con cambio de cables y fundas"), "60 €", "48 h", "80 €", "72 h"],
            ["Purgado de frenos", "18 €", "24 h", "", "24 h"],
            ["Centrado de rueda", "12 €", "En el día", "12 €", "En el día"],
        ],
        colWidths=[175, 65, 65, 65, 65],
    )
    main.setStyle(TableStyle(GRID + [
        ("SPAN", (0, 0), (0, 1)), ("SPAN", (1, 0), (2, 0)), ("SPAN", (3, 0), (4, 0)),
        ("FONTNAME", (0, 0), (-1, 1), "Helvetica-Bold"),
        ("ALIGN", (1, 0), (-1, -1), "CENTER"),
    ]))
    # Sin ninguna línea: solo la alineación indica que es una tabla.
    parts = Table(
        [
            ["Pieza", "Referencia", "Precio", "Montaje incluido"],
            ["Cadena de 11 velocidades", "CAD-11", "22 €", "Sí"],
            ["Pastillas de freno", "PAS-02", "14 €", "Sí"],
            ["Cubierta antipinchazos", "CUB-28", "31 €", "No"],
            ["Cámara", "CAM-07", "6 €", "No"],
        ],
        colWidths=[170, 90, 70, 100],
    )
    parts.setStyle(TableStyle([("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold")]))
    build("tarifas-taller.pdf", [
        h1("Tarifas de taller"),
        h2("1. Mano de obra"),
        p("Los precios incluyen IVA. Una celda vacía significa que el servicio no se ofrece para ese tipo de bicicleta."),
        Spacer(1, 8), main,
        h2("2. Recambios habituales"),
        p("Precios de los recambios que hay siempre en existencias."),
        Spacer(1, 8), parts,
        h2("3. Presupuestos"),
        p("Los presupuestos caducan a los quince días. Si el cliente rechaza el presupuesto solo se cobra el diagnóstico."),
    ])


def scanned_note():
    """Una hoja "escaneada": imagen sin capa de texto, solo legible con OCR."""
    image = PILImage.new("RGB", (1400, 700), "white")
    draw = ImageDraw.Draw(image)
    # Vera viene con reportlab y tiene tildes; la fuente por defecto de Pillow no.
    font = Path(reportlab.__file__).parent / "fonts" / "Vera.ttf"
    big, normal = ImageFont.truetype(font, 48), ImageFont.truetype(font, 36)
    draw.text((60, 60), "Anexo firmado por la dirección", font=big, fill="black")
    lines = [
        "A partir del 1 de marzo la comisión por venta de",
        "bicicletas eléctricas sube al 4 por ciento.",
        "El pago se realiza junto con la nómina del mes siguiente.",
        "Las devoluciones descuentan la comisión ya abonada.",
    ]
    for i, line in enumerate(lines):
        draw.text((60, 180 + i * 70), line, font=normal, fill="black")
    image = image.rotate(0.6, fillcolor="white")  # un escaneo nunca sale recto
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)
    return Image(buffer, width=480, height=240)


def comisiones_ventas():
    rows = [["Código", "Categoría", "Ventas mensuales", "Comisión"]]
    categories = ["Carretera", "Montaña", "Urbana", "Eléctrica", "Infantil", "Accesorios"]
    brackets = ["0 a 2.000 €", "2.001 a 5.000 €", "5.001 a 9.000 €", "9.001 a 15.000 €",
                "15.001 a 25.000 €", "25.001 a 40.000 €", "Más de 40.000 €"]
    for c, category in enumerate(categories):
        for b, bracket in enumerate(brackets):
            rows.append([f"C{c + 1}-{b + 1}", category, bracket, f"{1 + 0.5 * b:.1f} %".replace(".", ",")])
    table = Table(rows, colWidths=[70, 120, 160, 80], repeatRows=1)
    table.setStyle(TableStyle(GRID + [("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                                      ("TOPPADDING", (0, 0), (-1, -1), 5),
                                      ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))
    build("comisiones-ventas.pdf", [
        h1("Comisiones de ventas"),
        h2("1. Alcance"),
        p("Se aplica al personal de tienda. La comisión se calcula sobre ventas sin IVA."),
        h2("2. Tabla de comisiones"),
        p("La comisión depende de la categoría y del volumen mensual vendido."),
        Spacer(1, 8), table,
        PageBreak(),
        h2("3. Anexo"),
        scanned_note(),
    ])


def trap():
    (OUT / "horario-taller.pdf").write_text(
        "Horario del taller: lunes a viernes de 10:00 a 20:00.\n"
        "Esto es un .txt renombrado a .pdf: el conector de PDF debe rechazarlo.\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    manual_taller()
    tarifas_taller()
    comisiones_ventas()
    trap()
    print("Generado en", OUT)
