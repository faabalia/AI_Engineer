#!/bin/sh
# Crea laboratorio-sql.zip para la entrega, sin secretos ni dependencias.
# Uso: sh empaquetar.sh
set -e
cd "$(dirname "$0")"

NOMBRE="laboratorio-sql"
ZIP="../$NOMBRE.zip"
rm -f "$ZIP"

# El zip se crea un nivel por encima para que no se incluya a sí mismo.
cd ..
zip -r "$NOMBRE.zip" "$NOMBRE" \
  -x "$NOMBRE/.env" \
  -x "$NOMBRE/node_modules/*" \
  -x "$NOMBRE/.venv/*" \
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
if unzip -Z1 "$NOMBRE.zip" | grep -qE '(^|/)\.env$'; then echo "ERROR: el zip contiene .env"; exit 1; else echo "OK  sin .env"; fi
if unzip -Z1 "$NOMBRE.zip" | grep -q 'node_modules/'; then echo "ERROR: el zip contiene node_modules"; exit 1; else echo "OK  sin node_modules"; fi
if unzip -Z1 "$NOMBRE.zip" | grep -q 'apuntes/'; then echo "ERROR: el zip contiene apuntes"; exit 1; else echo "OK  sin apuntes"; fi
if [ -z "$(ls "$NOMBRE/capturas" 2>/dev/null | grep -v '^\.')" ]; then echo "AVISO: la carpeta capturas/ está vacía"; else echo "OK  con capturas"; fi
CLAVE=$(grep '^OPENAI_API_KEY=' "$NOMBRE/.env" 2>/dev/null | cut -d= -f2-)
if [ -n "$CLAVE" ] && [ "$CLAVE" != "<tu clave del curso>" ]; then
  rm -rf /tmp/zip-check-$$ && mkdir /tmp/zip-check-$$ && unzip -q "$NOMBRE.zip" -d /tmp/zip-check-$$
  if grep -rqF -- "$CLAVE" /tmp/zip-check-$$; then rm -rf /tmp/zip-check-$$; echo "ERROR: la clave aparece dentro del zip"; exit 1; else echo "OK  la clave no aparece en ningún archivo"; fi
  rm -rf /tmp/zip-check-$$
fi
