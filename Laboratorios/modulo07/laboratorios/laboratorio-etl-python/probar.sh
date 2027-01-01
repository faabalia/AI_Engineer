#!/usr/bin/env bash
# Repite las tres pruebas del enunciado. VACÍA la tabla canonical_documents al empezar.
# Requiere: docker compose up -d, .env y .venv con las dependencias.
set -euo pipefail
cd "$(dirname "$0")"

sql() { docker compose exec -T db psql -U rag -d rag -Atqc "$1"; }
rows() { sql "SELECT count(*) FROM canonical_documents"; }
run() { .venv/bin/python -m etl.main 2>/dev/null; }
check() { if [ "$2" = "$3" ]; then echo "  OK    $1: $2"; else echo "  FALLO $1: $2 (esperado $3)"; failed=1; fi; }
failed=0

# Pase lo que pase, el PDF y fuentes.json vuelven a su sitio.
OLD=fuentes/pdf/manual-taller.pdf
NEW=fuentes/pdf/manual-v2.pdf
backup=$(mktemp)
cp -p fuentes.json "$backup"
restore() {
  [ -f "$NEW" ] && mv "$NEW" "$OLD"
  cp -p "$backup" fuentes.json
  rm -f "$backup"
}
trap restore EXIT

sql "DROP TABLE IF EXISTS canonical_documents"

echo "Prueba 1: dos ejecuciones seguidas"
run >/dev/null; check "filas tras la 1ª" "$(rows)" 11
output=$(run);  check "filas tras la 2ª" "$(rows)" 11

echo "Prueba 2: el fichero trampa"
echo "$output" | grep "pdf-horario-taller" || true
check "falla en transform" "$(grep -c 'pdf-horario-taller \[transform\]' <<<"$output" || true)" 1
check "fuentes cargadas" "$(grep -o 'Cargados: [0-9]*' <<<"$output")" "Cargados: 11"

echo "Prueba 3: renombrar un PDF"
mv "$OLD" "$NEW"
sed "s#$OLD#$NEW#" "$backup" > fuentes.json
run >/dev/null
check "filas tras renombrar" "$(rows)" 11
check "filas del manual" "$(sql "SELECT count(*) FROM canonical_documents WHERE title = 'Manual de taller'")" 1
check "id del manual" "$(sql "SELECT id FROM canonical_documents WHERE title = 'Manual de taller'")" pdf-manual-taller
check "ruta nueva en source" "$(sql "SELECT source FROM canonical_documents WHERE id = 'pdf-manual-taller'")" "$NEW"

exit $failed
