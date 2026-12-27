#!/usr/bin/env bash
# Crea ../laboratorio-retrieval-seguro.zip solo con lo que se entrega.
set -euo pipefail
cd "$(dirname "$0")"
zip_file="$PWD/../laboratorio-retrieval-seguro.zip"
rm -f "$zip_file"
zip -qr "$zip_file" src fuentes fuentes.json esquema.sql compose.yaml README.md \
  informe.json resultados.md package.json package-lock.json tsconfig.json \
  vitest.config.ts vitest.integration.config.ts .env.example .nvmrc .gitignore empaquetar.sh

# La clave no puede ir dentro, en ningún fichero.
key="$(grep '^OPENAI_API_KEY=' .env | cut -d= -f2-)"
if [ -n "$key" ] && unzip -p "$zip_file" | grep -qF -- "$key"; then
  rm -f "$zip_file"; echo "ERROR: la clave aparece en el zip"; exit 1
fi
echo "Creado $zip_file"
