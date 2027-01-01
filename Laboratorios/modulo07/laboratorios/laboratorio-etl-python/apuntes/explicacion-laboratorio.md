# Laboratorio ETL en Python: apuntes de estudio

Pedalumbre, una tienda de bicis inventada. Mismo enunciado que la versión en TypeScript (`../laboratorio-etl`), rehecho desde cero con **Python y Docling**.

## Índice
0. Conceptos
1. Visión general
2. Docling
3. El código, pieza a pieza
4. Las tres pruebas
5. Errores reales y qué enseñan
6. Python frente a TypeScript
7. Límites
8. Preguntas de repaso
9. Comandos

---

## 0. Conceptos

**Por qué existe esto.** Un RAG solo responde bien si lo que indexa está limpio. El conocimiento de una empresa está repartido en formatos distintos; el ETL lo convierte todo a uno común antes de trocearlo y vectorizarlo. Un error aquí no da excepción: da respuestas equivocadas.

**ETL y ELT.** ETL: extraer, transformar y cargar. ELT: cargar en bruto y transformar después. Este laboratorio es ETL, con una copia en bruto (bronce) que permite volver a transformar sin releer el origen.

**Estructurado, semiestructurado, no estructurado.** Una tabla SQL; un JSON o un HTML; un PDF o un texto libre. El PDF es el peor: guarda **posiciones de letras**, no párrafos ni tablas.

**Documento canónico.** Un solo formato para todas las fuentes: `id`, `source`, `title`, `text` (Markdown), `updated_at`, `allowed_groups`. Lo que viene después (chunking, embeddings, búsqueda) no necesita saber de dónde salió. `source` guarda la **ruta** de la fuente (no el tipo) para rastrear el fichero; al renombrarlo, el upsert la actualiza en la misma fila.

**Arquitectura medallón.** Bronce: el original, sin tocar. Plata: limpio y con formato común (la tabla). Oro: listo para un uso concreto (no se hace aquí).

**Idempotencia.** Ejecutar una o diez veces deja el mismo resultado. Se consigue con un **id estable** y un **upsert**. Si el id saliera del nombre del fichero, renombrarlo crearía un duplicado y dejaría huérfano el antiguo. Si saliera del contenido, cada edición crearía otro.

**Estrategias de carga.** Completa (borrar y cargar todo), incremental (solo lo cambiado) o upsert (insertar o actualizar). Aquí se releen todas las fuentes y se hace upsert. Ojo: **un upsert no borra**. Si quitas una fuente del inventario, su fila se queda.

**Magic bytes.** Los primeros bytes identifican el formato: un PDF empieza por `%PDF-`. La extensión la escribe cualquiera.

**Permisos.** `allowed_groups` viaja con el documento desde la ingesta, para que la búsqueda pueda filtrar. Este laboratorio lo guarda, no lo aplica.

---

## 1. Visión general

```
fuentes.json ─► extract ─► bronze/ ─► transform ─► load (upsert) ─► canonical_documents
                   │                      │              │
                   └──────── si falla: id + fase + mensaje ────────► informe.json
```

| Fichero | Qué hace |
|---|---|
| `etl/models.py` | Los tipos |
| `etl/sources.py` | Lee y valida el inventario |
| `etl/connectors/` | `web.py`, `ticket.py`, `pdf.py`, `pdf_markdown.py`, `read_file.py` |
| `etl/pii.py` | Enmascarado |
| `etl/bronze.py` | Copia en bruto |
| `etl/db.py`, `esquema.sql` | Postgres |
| `etl/pipeline.py` | `run_pipeline` |
| `etl/report.py`, `etl/main.py`, `etl/export.py` | Informe, arranque y ejemplos |

---

## 2. Docling

### Qué hace que una librería simple no hace
Una librería como `pypdf` devuelve el texto que encuentra. Docling **analiza la página**:

1. Un modelo de **disposición** detecta qué es cada zona: encabezado, párrafo, lista, tabla, imagen, cabecera o pie.
2. Un modelo de **tablas** (TableFormer) reconstruye filas, columnas y celdas combinadas.
3. El **OCR** lee las zonas que son solo imagen.
4. El resultado es un `DoclingDocument`: elementos con **etiqueta** y **posición** (página y caja), que se exporta a Markdown.

### La comparación que justificó cambiar
Con una celda vacía, `pypdf` devolvía `Purgado de frenos 24 h`: no se sabe si 24 h es el precio o el plazo. No da error, pero el dato queda mal.

### Lo que resolvió solo
Orden de lectura en dos columnas, quitar cabecera y pie, tabla sin bordes, celda vacía, cabecera de dos niveles (`Bicicleta eléctrica - Precio`) y el anexo escaneado.

### Lo que hubo que resolver en el conector

| Problema | Solución |
|---|---|
| Todos los encabezados salen como `##` | El título pasa a `#` |
| El título aparecía al final o en mitad de una tabla | Se busca **el encabezado más alto de la página 1** y se mueve arriba |
| La tabla partida entre páginas salía como dos | Se unen tablas seguidas con la misma cabecera |
| Una conversión puede quedar a medias sin excepción | Se exige `result.status == SUCCESS` |

El orden importa: **primero el título, después las tablas**. Si el título está entre las dos mitades, no son "seguidas".

### Coste
Unos 1,4 GB de dependencias, descarga de modelos la primera vez y segundos por conversión. Para PDF sencillos de una columna no compensa.

---

## 3. El código, pieza a pieza

### Tipos (`models.py`)
`Source ─extract→ RawDocument ─transform→ CanonicalDocument`

- `dataclass(frozen=True)`: no se pueden reasignar sus campos.
- `Protocol`: tipado estructural. Un conector cumple la interfaz por tener `extract` y `transform`, sin heredar.
- `StrEnum`: `SourceType.PDF` se comporta como el texto `"pdf"`.

### Inventario (`sources.py`)
Valida campos, tipo, ids repetidos y grupos. El id solo admite `[A-Za-z0-9_-]` porque es un nombre de carpeta (evita `../`). Un inventario erróneo **detiene todo**; una fuente que falla, no.

### Web (`web.py`)
Elimina `script`, `style`, `nav`, `footer`, `aside`; toma `<main>` o `<body>`; convierte con `markdownify`. Decodifica en UTF-8 estricto: mejor fallar que guardar acentos rotos.

### Tickets y datos personales (`ticket.py`, `pii.py`)
- Un ticket con todos sus mensajes es **un** documento.
- `extract` devuelve solo su ticket, no el fichero entero.
- Clientes: todos los `author` que no sean `Soporte`.
- Teléfonos: de 9 a 14 dígitos con separadores. Un pedido de 8 cifras se conserva.
- Nombres: completo y por palabras, los más largos primero, sin partículas (`del`).
- Se enmascara **campo a campo**, ya interpretado el JSON. En bruto, un salto de línea es `\n`, y esa `n` pegada al número impide detectarlo.

Enmascarar por reglas es predecible y gratis, pero solo encuentra lo que conoce. Para nombres de terceros haría falta un modelo de reconocimiento de entidades.

### PDF (`pdf.py`)
1. `assert_is_pdf`, antes del parser.
2. Convertir **los mismos bytes** que fueron a bronce (`DocumentStream`).
3. Comprobar `result.status`.
4. Título y tablas.

- `@cache` en `default_converter`: los modelos se cargan una vez, y solo si hay un PDF.
- El conversor se puede **inyectar**: así un test simula una conversión a medias.

### Bronce (`bronze.py`)
`bronze/<id>/<fecha de lectura>.<ext>`, abierto en modo `"xb"`: nunca sobrescribe. Contiene datos sin enmascarar, así que queda fuera de git y del zip.

### Carga (`db.py`)
```sql
INSERT INTO canonical_documents (...) VALUES (...)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, ...
```
- `ON CONFLICT` necesita una clave única: el `PRIMARY KEY`.
- `EXCLUDED` es la fila que se intentó insertar.
- `autocommit`: cada documento se confirma solo.
- Parámetros (`%(id)s`), nunca concatenar: evita la inyección SQL.
- `CREATE TABLE IF NOT EXISTS` no modifica una tabla que ya existe: si cambias columnas, no se aplican.

### El pipeline (`pipeline.py`)
Una variable `phase` avanza de `extract` a `transform` y a `load`; el `except` la lee. Recibe `connectors`, `save_raw` y `load` desde fuera (**inyección de dependencias**), así no sabe de tipos, ficheros ni bases de datos.

Capturar `Exception` es normalmente mala idea. Aquí es intencionado: el fallo no se oculta, queda en el informe.

### Tests
- Junto al código, `*_test.py`.
- Rápidos por defecto; `-m integration` para Docling y Postgres.
- `conftest.py` crea un **esquema temporal** por test y lo borra.

---

## 4. Las tres pruebas

| Prueba | Resultado | Qué demuestra |
|---|---|---|
| Dos ejecuciones | 11 filas y 11 filas | El upsert es idempotente |
| Trampa | Falla en `transform`; 11 cargadas | La validación y el aislamiento de fallos funcionan |
| Renombrar PDF | 11 filas, mismo id | La identidad viene del inventario |

La trampa falla en `transform` y no en `extract` porque `extract` solo lee bytes; así su copia queda en bronce.

---

## 5. Errores reales y qué enseñan

| Qué pasó | Causa | Lección |
|---|---|---|
| El OCR no cargaba su modelo | Sin `onnxruntime`, Docling usó el motor PyTorch, y `torch.load` rechazó el formato antiguo | No desactivar una protección: usar otro motor |
| Faltaban partes de un PDF y el programa terminó bien | Conversión parcial | Comprobar el estado, no solo las excepciones |
| El OCR fallaba todas las tildes | La fuente con la que **generamos** el anexo no las tenía | Mirar la entrada antes de culpar a la herramienta |
| El título salía al final | Orden de lectura de Docling | Comparar siempre la salida con el documento original |

---

## 6. Python frente a TypeScript

| Tema | TypeScript | Python |
|---|---|---|
| PDF | `unpdf` y heurística de títulos, viñetas y líneas | Docling y dos arreglos |
| HTML | `cheerio` + `turndown` | `beautifulsoup4` + `markdownify` |
| Contratos | `interface` | `Protocol` |
| Tipos | Los comprueba el compilador | Las anotaciones **no se comprueban** al ejecutar (aquí no se usa mypy) |
| Postgres | `pg`, `$1` | `psycopg`, `%(nombre)s` |
| Tests | Vitest | pytest |

La idea importante: la arquitectura es la misma. Cambia el lenguaje y la calidad de la extracción.

---

## 7. Límites
- La regla del título y la unión de tablas están ajustadas a estos PDF.
- Las secciones quedan todas en `##`.
- El OCR se equivoca (`poor`).
- No detecta terceros (`Marta`) ni nombres sin tilde; `Rosa` enmascararía el color.
- `updated_at` de PDF y web es la fecha del fichero.
- No hay borrado de documentos retirados.

---

## 8. Preguntas de repaso

1. ¿Por qué el id no sale del nombre del fichero?
2. ¿Qué pasa si quito una fuente de `fuentes.json`?
3. ¿Por qué se guarda bronce antes de transformar?
4. ¿Por qué no basta con la extensión `.pdf`?
5. ¿Qué diferencia hay entre extraer texto y analizar la disposición?
6. ¿Cómo añadirías un cuarto tipo de fuente?
7. ¿Por qué `autocommit` y no una transacción para todo?
8. ¿Qué dato personal se escapa y por qué?
9. Si trocearas cada documento en varios chunks, ¿bastaría el upsert?

### Respuestas breves
1. Renombrarlo crearía un documento nuevo y dejaría el viejo.
2. Su fila sigue en la tabla; habría que borrarla aparte.
3. Para tener el original si `transform` falla o mejora, sin releer el origen.
4. Es solo parte del nombre; se comprueban los bytes.
5. Extraer da letras; analizar dice qué es cada bloque y cómo se relaciona.
6. Un valor en `SourceType`, un conector con `extract` y `transform`, registrarlo en `create_connectors`. La tabla no cambia, porque `source` es la ruta. `pipeline.py` no cambia. Si necesita campos propios, también `sources.py`.
7. Con una sola transacción, un fallo desharía las cargas buenas.
8. `Marta`: no es `author` de ningún mensaje.
9. No: si el documento pasa a tener menos chunks, sobran los antiguos. Habría que borrarlos e insertar los nuevos en una misma transacción.

---

## 9. Comandos

```bash
docker compose up -d
.venv/bin/python -m etl.main          # pipeline
.venv/bin/python -m etl.export        # ejemplos/
.venv/bin/pytest                      # tests rápidos
.venv/bin/pytest -m integration       # Docling y Postgres
bash probar.sh                        # las tres pruebas (vacía la tabla)
bash empaquetar.sh                    # zip de entrega
docker compose down
```
