#!/bin/sh
# Crea laboratorio-etl.zip para la entrega, sin .env ni dependencias.
# Uso: sh empaquetar.sh
set -e
cd "$(dirname "$0")"

NOMBRE="laboratorio-etl"
ZIP="../$NOMBRE.zip"
rm -f "$ZIP"

# El zip se crea un nivel por encima para que no se incluya a sí mismo.
cd ..
zip -r "$NOMBRE.zip" "$NOMBRE" \
  -x "$NOMBRE/.env" \
  -x "$NOMBRE/node_modules/*" \
  -x "$NOMBRE/.venv/*" \
  -x "$NOMBRE/bronze/*" \
  -x "$NOMBRE/apuntes/*" \
  -x "$NOMBRE/.git/*" \
  -x "*/.DS_Store" \
  -x "$NOMBRE/*.zip" > /dev/null

echo "Creado: $(pwd)/$NOMBRE.zip"
echo
echo "== Contenido"
unzip -Z1 "$NOMBRE.zip"

echo
echo "== Comprobaciones"
FALLOS=0
LISTA=$(unzip -Z1 "$NOMBRE.zip")

# Lo que NO debe estar.
for PROHIBIDO in '(^|/)\.env$' 'node_modules/' '\.venv/' '(^|/)bronze/' '(^|/)\.git/' '(^|/)apuntes/'; do
  if echo "$LISTA" | grep -qE "$PROHIBIDO"; then echo "ERROR: el zip contiene $PROHIBIDO"; FALLOS=1; fi
done
[ "$FALLOS" = 0 ] && echo "OK  sin .env, node_modules, .venv, bronze, .git ni apuntes"

# Lo que SÍ debe estar (entregable del enunciado).
for REQUERIDO in compose.yaml esquema.sql fuentes.json README.md informe.json package.json \
  fuentes/tickets.json src/pipeline.ts src/connectors/pdf.ts src/connectors/web.ts src/connectors/ticket.ts; do
  if ! echo "$LISTA" | grep -q "$NOMBRE/$REQUERIDO\$"; then echo "ERROR: falta $REQUERIDO"; FALLOS=1; fi
done
echo "$LISTA" | grep -q "$NOMBRE/fuentes/pdf/.*\.pdf" || { echo "ERROR: faltan los PDFs"; FALLOS=1; }
echo "$LISTA" | grep -q "$NOMBRE/fuentes/web/.*\.html" || { echo "ERROR: faltan los HTML"; FALLOS=1; }
for TIPO in pdf web ticket; do
  echo "$LISTA" | grep -q "$NOMBRE/ejemplos/$TIPO-.*\.md" || { echo "ERROR: falta un ejemplo de tipo $TIPO en ejemplos/"; FALLOS=1; }
done
[ "$FALLOS" = 0 ] && echo "OK  están todos los entregables"

# Los ejemplos exportados no deben llevar teléfonos (9 dígitos seguidos, ignorando separadores).
TMP=$(mktemp -d)
unzip -q "$NOMBRE.zip" "$NOMBRE/ejemplos/*" "$NOMBRE/informe.json" -d "$TMP"
if cat "$TMP/$NOMBRE"/ejemplos/*.md "$TMP/$NOMBRE/informe.json" | tr -d ' .-' | grep -qE '[0-9]{9}'; then
  echo "ERROR: ejemplos/ o informe.json contienen algo parecido a un teléfono"; FALLOS=1
else
  echo "OK  ejemplos/ e informe.json sin teléfonos"
fi
rm -rf "$TMP"

[ "$FALLOS" = 0 ] || exit 1
echo
echo "Zip listo para entregar."
