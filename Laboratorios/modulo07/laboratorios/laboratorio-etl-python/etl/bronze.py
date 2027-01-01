"""Capa bronce: la copia en bruto de cada lectura, antes de transformar nada."""

from pathlib import Path

from etl.models import RawDocument


def save_to_bronze(bronze_dir: Path, raw: RawDocument) -> Path:
    """Guarda bronze/<id>/<fecha de lectura>.<extensión> y devuelve la ruta."""
    folder = bronze_dir / raw.source.id  # el id ya viene validado: no puede salirse de bronze/
    folder.mkdir(parents=True, exist_ok=True)
    stamp = raw.read_at.strftime("%Y%m%dT%H%M%S%fZ")
    path = folder / f"{stamp}{raw.source.path.suffix}"
    with path.open("xb") as file:  # "x": falla si ya existe, bronce nunca se sobrescribe
        file.write(raw.content)
    return path
