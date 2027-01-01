#!/usr/bin/env bash
# Crea ../laboratorio-etl-python.zip con lo que pide el enunciado.
set -euo pipefail
cd "$(dirname "$0")"
name=$(basename "$PWD")
zip_path="../$name.zip"

for f in informe.json README.md esquema.sql compose.yaml fuentes.json ejemplos; do
  [ -e "$f" ] || { echo "Falta $f"; exit 1; }
done
if grep -rEq '[0-9]{3}[ .-]?[0-9]{3}[ .-]?[0-9]{3}' ejemplos/ticket-* informe.json; then
  echo "Hay algo que parece un teléfono en los entregables"; exit 1
fi

rm -f "$zip_path"
cd ..
zip -qr "$name.zip" "$name" \
  -x "$name/.env" "$name/.venv/*" "$name/bronze/*" "$name/.git/*" "$name/apuntes/*" \
     "*__pycache__*" "*.pytest_cache*" "*.DS_Store"
echo "Creado $name.zip"
