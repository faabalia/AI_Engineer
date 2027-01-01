# laboratorio-etl-python · Pedalumbre (tienda de bicis)

Pipeline ETL que lee PDFs, páginas HTML y tickets de soporte, los convierte en **documentos canónicos en Markdown** y los guarda en Postgres. Se puede ejecutar las veces que haga falta sin duplicar nada. Todos los datos son inventados.

```
fuentes.json ─► extract ─► bronze/ (copia en bruto) ─► transform ─► load (upsert) ─► canonical_documents
```

## Cómo ejecutarlo

Requiere Python 3.11 o superior (probado con 3.14) y Docker.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt   # ~1,4 GB: Docling usa PyTorch
cp .env.example .env
docker compose up -d
.venv/bin/python -m etl.main                    # pipeline: escribe informe.json y bronze/
.venv/bin/python -m etl.export                  # exporta un documento de cada tipo a ejemplos/
docker compose down                             # al terminar
```

La primera ejecución descarga los modelos de Docling y tarda unos minutos.

- `.venv/bin/pytest`: tests rápidos, sin Docker.
- `.venv/bin/pytest -m integration`: tests con Docling y Postgres reales, en un esquema temporal.
- `bash probar.sh`: repite las tres pruebas de abajo (**vacía la tabla** al empezar).
- `.venv/bin/python scripts/generate_sources.py`: regenera los PDF y el fichero trampa.

## Estructura

| Ruta | Qué es |
|---|---|
| `fuentes/`, `fuentes.json` | Las fuentes y su inventario. El `id` sale de aquí, no del nombre del fichero. |
| `etl/models.py` | `CanonicalDocument`, `Source`, `RawDocument`, `Connector`. |
| `etl/connectors/` | `pdf.py`, `web.py`, `ticket.py`: misma interfaz (`extract`, `transform`). |
| `etl/pipeline.py` | `run_pipeline`: no sabe de qué tipo es cada fuente. |
| `etl/bronze.py`, `etl/db.py`, `esquema.sql` | Capa bronce (ficheros) y capa plata (Postgres). |
| `etl/pii.py` | Enmascarado de nombres y teléfonos. |
| `informe.json`, `ejemplos/` | Informe de una ejecución y un documento de cada tipo. |

Los tests (`*_test.py`) están junto al código.

## Los PDF y Docling

Los PDF son difíciles a propósito, y por eso se usa [Docling](https://github.com/docling-project/docling) y no una librería que solo extrae texto.

| PDF | Dificultad |
|---|---|
| `manual-taller.pdf` | Dos columnas, viñetas, cabecera y pie de página. |
| `tarifas-taller.pdf` | Cabecera de dos niveles, celdas combinadas y vacías, tabla sin bordes. |
| `comisiones-ventas.pdf` | Tabla partida entre dos páginas y anexo escaneado (OCR). |
| `horario-taller.pdf` | Trampa: un `.txt` renombrado. |

Lo que Docling no resuelve y hace el conector: poner el título (el encabezado más alto de la primera página) al principio como `#`, unir las tablas partidas y rechazar las conversiones incompletas (`result.status`). El OCR se configura con `onnxruntime` porque el motor por defecto no cargaba su modelo.

## Decisiones de diseño

- **Id estable** de `fuentes.json`: renombrar un fichero no crea un documento nuevo.
- **`source` es la ruta:** guarda el `path` de `fuentes.json`, así que cada documento se puede rastrear hasta su fichero (los cinco tickets comparten `fuentes/tickets.json`). El tipo ya va en el prefijo del `id`.
- **Idempotencia:** `INSERT ... ON CONFLICT (id) DO UPDATE`. Cada documento se confirma por separado.
- **Un ticket = un documento.** Cada ticket tiene su entrada en `fuentes.json` (con `ticketId`).
- **`%PDF-` se valida al inicio de `transform`:** la trampa falla ahí y su copia queda en bronce.
- **Bronce cuenta como parte de `extract`** en el informe.
- **Enmascarado sin modelo:** los nombres salen del campo `author` (todos menos `Soporte`); los teléfonos son grupos de 9 a 14 dígitos. Se aplica campo a campo, no sobre el JSON en bruto.
- **Nombres en estilo Python** (`updated_at`, `allowed_groups`); `fuentes.json` mantiene `allowedGroups`.

## Resultado de las tres pruebas

Ejecutadas con `bash probar.sh`, partiendo de la tabla vacía.

### 1. Dos ejecuciones seguidas

| Ejecución | Fuentes | Cargados | Errores | Filas en `canonical_documents` |
|---|---|---|---|---|
| 1 | 12 | 11 | 1 | **11** |
| 2 | 12 | 11 | 1 | **11** |

Por tipo de fuente son 3 `pdf`, 3 `web` y 5 `ticket`. En `bronze/` sí hay una copia nueva por ejecución: es un histórico.

### 2. El fichero trampa

Falla en la fase **`transform`**, y las otras 11 fuentes se cargan igualmente:

```
pdf-horario-taller [transform]: No es un PDF válido: no empieza por "%PDF-" (empieza por 'Horario del taller: ')
```

### 3. Renombrar un PDF

`manual-taller.pdf` pasa a `manual-v2.pdf` y se cambia solo su `path` en `fuentes.json`. Siguen **11 filas**, con una sola fila "Manual de taller" y el mismo id, `pdf-manual-taller`. Su `source` pasa a ser `fuentes/pdf/manual-v2.pdf`.

## Límites conocidos

- La regla del título y la unión de tablas están pensadas para estos PDF. Dos tablas distintas con la misma cabecera y sin texto en medio se unirían.
- Docling deja todas las secciones en `##`.
- El OCR comete errores (`poor` en vez de `por` en el anexo).
- No se detectan nombres de terceros (`Marta` en TK-2004) ni un cliente escrito sin su tilde. Un nombre como `Rosa` también enmascararía el color.
- `bronze/` guarda los originales **sin enmascarar**: no se entrega ni se sube a git.
- `updated_at` de PDF y web es la fecha de modificación del fichero: copiarlo puede cambiarla.
- Con tickets reales habría que revisar las obligaciones del RGPD.
