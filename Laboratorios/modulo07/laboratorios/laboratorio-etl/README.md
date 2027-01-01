# laboratorio-etl · Clínica Veterinaria Huellas

Pipeline ETL que lee PDFs, páginas HTML y tickets de soporte de una clínica veterinaria inventada, los convierte en **documentos canónicos en Markdown** y los guarda en Postgres. Se puede ejecutar tantas veces como haga falta sin duplicar nada.

```
fuentes.json ─► extract ─► bronze/ (copia en bruto) ─► transform ─► load (upsert) ─► canonical_documents
 (inventario)   por conector                           por conector   ON CONFLICT (id)     (Postgres)
```

## Cómo ejecutarlo

Requiere Node ≥ 22 (`nvm use` lee `.nvmrc`) y Docker.

```bash
nvm use
npm install
cp .env.example .env            # DATABASE_URL apunta al puerto 5433
docker compose up -d            # Postgres con pgvector
npm run pipeline                # ejecuta el pipeline; escribe informe.json y bronze/
npm run exportar                # (opcional) exporta un documento de cada tipo a ejemplos/
docker compose down             # apagar el contenedor al terminar
```

`bash probar.sh` repite las tres pruebas de abajo de principio a fin y dice si pasan (vacía la tabla al empezar y restaura los ficheros que toca).

Otros comandos: `npm test` (112 tests unitarios, sin Docker), `npm run test:integracion` (17 tests contra Postgres, en un esquema temporal que se borra), `npm run test:todo` (typecheck + ambos) y `npm run generar-fuentes` (regenera los PDFs y el fichero trampa).

## Estructura

| Ruta | Qué es |
|---|---|
| `fuentes/` y `fuentes.json` | Las fuentes y su inventario. El `id` de cada fuente sale de `fuentes.json`, **no** del nombre del fichero. |
| `esquema.sql` | Tabla `canonical_documents` (`CREATE TABLE IF NOT EXISTS`). |
| `src/types.ts` | `CanonicalDocument`, `Source`, `Connector`, `PipelineReport`. |
| `src/connectors/` | `pdf.ts`, `web.ts` y `ticket.ts`: misma interfaz (`extract()` y `transform()`). |
| `src/pipeline.ts` | `runPipeline`: no sabe de qué tipo es cada fuente. |
| `src/bronze.ts`, `src/load.ts` | Capa bronce (ficheros) y capa plata (upsert en Postgres). |
| `src/pii.ts` | Enmascarado de nombres y teléfonos. |
| `informe.json` | Informe de una ejecución. |
| `ejemplos/` | Un documento canónico de cada tipo exportado en Markdown. |

## Decisiones de diseño

- **Id estable:** viene de `fuentes.json`. Por eso renombrar un fichero no crea un documento nuevo.
- **`source` es la ruta:** guarda el `path` de `fuentes.json`, así que cada documento se puede rastrear hasta su fichero (los cinco tickets comparten `fuentes/tickets.json`). El tipo no se repite: ya va en el prefijo del `id`.
- **Idempotencia:** `INSERT ... ON CONFLICT (id) DO UPDATE`. Un solo `INSERT` es atómico, así que no hace falta una transacción explícita (con varios chunks por documento sí haría falta).
- **Un ticket = un documento:** con todos sus mensajes. Cada ticket tiene su entrada en `fuentes.json` (con `ticketId`) porque `transform()` devuelve un único documento.
- **Validación `%PDF-`:** al inicio de `transform()` del conector de PDF, antes de pasar el contenido al parser. Por eso la trampa falla en `transform` y su copia en bruto queda guardada en bronce.
- **Bronce dentro de la fase `extract`:** si falla guardar la copia en bruto, el error se informa como `extract`.
- **Enmascarado sin modelo:** los nombres de cliente se leen del campo `author` (todos menos `Soporte`) y se sustituyen, completos y por palabras, por `[cliente]`; los teléfonos (9–14 dígitos con separadores) por `[teléfono]`.
- **PDF a Markdown:** `unpdf` devuelve texto plano; el título, las secciones numeradas y las viñetas se reconstruyen con reglas sencillas, válidas para estos PDFs (una columna, secciones numeradas).

## Resultado de las tres pruebas

Resultados reales, ejecutados con `npm run pipeline` contra el Postgres de `compose.yaml` partiendo de la tabla vacía.

### 1. Dos ejecuciones seguidas

| Ejecución | Fuentes | Cargados | Errores | Filas en `canonical_documents` |
|---|---|---|---|---|
| 1 | 12 | 11 | 1 | **11** |
| 2 | 12 | 11 | 1 | **11** |

Reparto en la tabla por tipo de fuente: 3 `pdf`, 3 `web`, 5 `ticket`. La segunda ejecución actualiza las filas existentes (`ingested_at` cambia) pero no añade ninguna. En `bronze/` sí hay una copia nueva por ejecución: bronce es un histórico, la idempotencia es propiedad de la capa plata.

### 2. El fichero trampa

`fuentes/pdf/calendario-vacunacion.pdf` es un `.txt` con extensión `.pdf`. Falla en la fase **`transform`**:

```
pdf-calendario-vacunacion [transform]: El fichero no es un PDF válido: no empieza por "%PDF-" (empieza por "Calendario d")
```

`extract` funciona (solo lee bytes), y la copia en bruto queda en `bronze/pdf-calendario-vacunacion/`. Las otras **11 fuentes se cargan igualmente**: el error se anota en `informe.json` y el pipeline sigue.

### 3. Renombrar un PDF

Se renombró `fuentes/pdf/manual-urgencias.pdf` a `urgencias-v2.pdf` y se cambió solo su `path` en `fuentes.json` (el `id` `pdf-manual-urgencias` no se tocó). Tras volver a ejecutar:

- Siguen **11 filas**, sin documento nuevo.
- La fila `pdf-manual-urgencias` es la misma (mismo `id`, mismo título) y su `source` pasa a ser `fuentes/pdf/urgencias-v2.pdf`.
- Bronce guardó una copia más de esa fuente, ahora leída desde la nueva ruta.

Si el id saliera del nombre del fichero, habría aparecido un documento nuevo y quedaría el antiguo huérfano en la base.

## Límites conocidos

- La conversión de PDF usa reglas pensadas para PDFs de una columna con secciones numeradas. Para columnas, tablas o escaneados haría falta Docling, OCR o un modelo multimodal.
- El enmascarado solo conoce los nombres de los `author` de cada ticket: el nombre de un tercero citado en el texto no se detecta sin un modelo. Un cliente con un nombre muy corto o común puede sobre-enmascarar alguna palabra.
- Antes de ingestar tickets reales con datos de terceros hay que consultar las implicaciones legales (RGPD). Los de este laboratorio son inventados.

## Buenas prácticas

- Los datos de los tickets son inventados.
- `.env`, `node_modules` y `bronze/` no se entregan ni se suben a git.
- Al terminar: `docker compose down`.
