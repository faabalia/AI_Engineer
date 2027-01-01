"""Arreglos sobre el Markdown de Docling. Funciones puras: se prueban sin cargar modelos."""


def promote_title(markdown: str, title: str) -> str:
    """Quita el título de donde lo haya dejado Docling y lo pone al principio como '#'."""
    blocks = _blocks(markdown)
    for index, block in enumerate(blocks):
        if block.startswith("#") and block.lstrip("#").strip() == title:
            del blocks[index]
            break
    return "\n\n".join([f"# {title}", *blocks])


def merge_split_tables(markdown: str) -> str:
    """Une dos tablas seguidas con la misma cabecera: es una sola, partida entre páginas."""
    merged: list[str] = []
    for block in _blocks(markdown):
        previous = merged[-1] if merged else ""
        if _is_table(block) and _is_table(previous) and _header(block) == _header(previous):
            rows = block.split("\n")[2:]  # sin la cabecera repetida ni la línea de guiones
            merged[-1] = "\n".join([previous, *rows])
        else:
            merged.append(block)
    return "\n\n".join(merged)


def _blocks(markdown: str) -> list[str]:
    return [block.strip() for block in markdown.split("\n\n") if block.strip()]


def _is_table(block: str) -> bool:
    return block.startswith("|")


def _header(table: str) -> list[str]:
    # Se comparan las celdas sin espacios: el ancho de las columnas puede variar.
    return [cell.strip() for cell in table.split("\n")[0].split("|")]
