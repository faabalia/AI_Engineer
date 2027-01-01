#!/usr/bin/env bash
# Ejecuta las tres pruebas del enunciado de principio a fin y dice si pasan.
# Uso: bash probar.sh
#
# Qué hace (y qué toca):
#   - Levanta Postgres si no está en marcha.
#   - VACÍA la tabla canonical_documents para que los recuentos sean comparables
#     (son datos derivados: se regeneran con npm run pipeline).
#   - Renombra temporalmente un PDF y edita fuentes.json; los restaura SIEMPRE al terminar,
#     incluso si lo interrumpes con Ctrl+C.
#   - Sobrescribe informe.json y añade copias a bronze/.
set -u
cd "$(dirname "$0")"

# Usa el Node del proyecto (.nvmrc) si nvm está disponible.
if [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" && nvm use >/dev/null; fi

PDF="fuentes/pdf/manual-urgencias.pdf"
PDF_RENOMBRADO="fuentes/pdf/urgencias-v2.pdf"
BACKUP="$(mktemp -d)"
FALLOS=0

# --- Restauración garantizada ------------------------------------------------
restaurar() {
  [ -f "$PDF_RENOMBRADO" ] && mv "$PDF_RENOMBRADO" "$PDF"
  [ -f "$BACKUP/fuentes.json" ] && cp "$BACKUP/fuentes.json" fuentes.json
  rm -rf "$BACKUP"
}
trap restaurar EXIT
trap 'echo; echo "Interrumpido: restaurando ficheros..."; exit 130' INT TERM
cp fuentes.json "$BACKUP/fuentes.json"

# --- Utilidades --------------------------------------------------------------
sql() { docker compose exec -T db psql -U rag -d rag -At -c "$1"; }
filas() { sql "SELECT count(*) FROM canonical_documents"; }
titulo() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
comprobar() { # descripción, esperado, obtenido
  if [ "$2" = "$3" ]; then printf '  \033[32mOK\033[0m   %s (%s)\n' "$1" "$3"
  else printf '  \033[31mFALLO\033[0m %s: esperado %s, obtenido %s\n' "$1" "$2" "$3"; FALLOS=1; fi
}
informe() { node -e "const r=JSON.parse(require('fs').readFileSync('informe.json','utf8'));$1"; }

# --- Preparación ---------------------------------------------------------------
titulo "Preparación"
[ -f .env ] || { echo "Falta .env: ejecuta  cp .env.example .env"; exit 1; }
docker compose up -d >/dev/null 2>&1 || { echo "No se pudo levantar Docker (¿está abierto Docker Desktop?)"; exit 1; }
for i in $(seq 1 30); do
  docker compose exec -T db pg_isready -U rag -d rag >/dev/null 2>&1 && break
  [ "$i" = 30 ] && { echo "Postgres no responde"; exit 1; }
  sleep 1
done
echo "  Postgres listo en el puerto 5433"
npm run -s pipeline >/dev/null 2>&1   # crea la tabla si no existe
sql "TRUNCATE canonical_documents" >/dev/null
comprobar "tabla vacía al empezar" 0 "$(filas)"

# --- Prueba 1 ------------------------------------------------------------------
titulo "Prueba 1 · Dos ejecuciones seguidas"
npm run -s pipeline | grep -E "cargados|Errores"
F1=$(filas)
npm run -s pipeline | grep -E "cargados|Errores"
F2=$(filas)
comprobar "filas tras la ejecución 1" 11 "$F1"
comprobar "filas tras la ejecución 2 (no duplica)" 11 "$F2"

# --- Prueba 2 ------------------------------------------------------------------
titulo "Prueba 2 · El fichero trampa"
echo "  Error registrado:"
informe "r.errors.forEach(e=>console.log('    '+e.sourceId+' ['+e.phase+']: '+e.message))"
comprobar "número de errores" 1 "$(informe 'console.log(r.errors.length)')"
comprobar "fuente que falla" pdf-calendario-vacunacion "$(informe 'console.log(r.errors[0].sourceId)')"
comprobar "fase en la que falla" transform "$(informe 'console.log(r.errors[0].phase)')"
comprobar "las demás se cargan igualmente" 11 "$(informe 'console.log(r.loaded.length)')"
comprobar "la trampa NO está en la tabla" 0 "$(sql "SELECT count(*) FROM canonical_documents WHERE id='pdf-calendario-vacunacion'")"
comprobar "su copia en bruto sí está en bronce" 1 "$([ -n "$(ls bronze/pdf-calendario-vacunacion 2>/dev/null)" ] && echo 1 || echo 0)"

# --- Prueba 3 ------------------------------------------------------------------
titulo "Prueba 3 · Renombrar un PDF"
ANTES=$(sql "SELECT id FROM canonical_documents ORDER BY id" | md5)
echo "  $PDF  ->  $PDF_RENOMBRADO  (y la ruta en fuentes.json; el id no se toca)"
mv "$PDF" "$PDF_RENOMBRADO"
sed -i.tmp "s#$PDF#$PDF_RENOMBRADO#" fuentes.json && rm -f fuentes.json.tmp
npm run -s pipeline | grep -E "cargados|Errores"
comprobar "filas tras renombrar (sin documento nuevo)" 11 "$(filas)"
comprobar "mismos ids que antes" "$ANTES" "$(sql "SELECT id FROM canonical_documents ORDER BY id" | md5)"
comprobar "su fila guarda la ruta nueva en source" "$PDF_RENOMBRADO" "$(sql "SELECT source FROM canonical_documents WHERE id='pdf-manual-urgencias'")"

# --- Restauración y resumen -------------------------------------------------------
titulo "Restaurando ficheros"
restaurar
trap - EXIT
comprobar "el PDF vuelve a su nombre" 1 "$([ -f "$PDF" ] && [ ! -f "$PDF_RENOMBRADO" ] && echo 1 || echo 0)"
comprobar "fuentes.json restaurado" 1 "$(grep -c "$PDF" fuentes.json)"
npm run -s pipeline >/dev/null 2>&1
comprobar "estado final: filas en la tabla" 11 "$(filas)"

echo
if [ "$FALLOS" = 0 ]; then printf '\033[32mTodas las pruebas pasan.\033[0m\n'; else printf '\033[31mHay pruebas que fallan.\033[0m\n'; exit 1; fi
