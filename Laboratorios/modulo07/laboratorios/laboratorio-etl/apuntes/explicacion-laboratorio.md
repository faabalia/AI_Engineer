# Laboratorio ETL: explicación paso a paso (para estudiar)

Pipeline ETL en TypeScript que lee **PDFs, páginas HTML y tickets**, los convierte en **documentos canónicos en Markdown** y los guarda en **Postgres** de forma **idempotente**. La empresa inventada es la *Clínica Veterinaria Huellas*.

Este documento sigue el orden en que se construyó. Cada paso explica **qué se hizo, por qué y qué alternativa se descartó**, y al final hay preguntas para autoevaluarte.

---

## Índice

0. [Conceptos del módulo que necesitas tener claros](#0-conceptos-del-módulo)
1. [Visión general y mapa del código](#1-visión-general)
2. [Paso 0 · Docker y por qué no arrancaba](#paso-0--docker-y-por-qué-no-arrancaba)
3. [Paso 1 · Preparar el proyecto](#paso-1--preparar-el-proyecto)
4. [Paso 2 · Las fuentes](#paso-2--las-fuentes)
5. [Paso 3 · Los tipos y contratos](#paso-3--los-tipos-y-contratos)
6. [Paso 4 · Leer y validar `fuentes.json`](#paso-4--leer-y-validar-fuentesjson)
7. [Paso 5 · Conector web](#paso-5--conector-web)
8. [Paso 6 · Conector de tickets y enmascarado](#paso-6--conector-de-tickets-y-enmascarado-de-datos-personales)
9. [Paso 7 · Conector de PDF](#paso-7--conector-de-pdf)
10. [Paso 8 · Bronce y carga en Postgres](#paso-8--bronce-y-carga-en-postgres)
11. [Paso 9 · `runPipeline` y `main.ts`](#paso-9--runpipeline-y-maints)
12. [Paso 10 · Ejecución real y las tres pruebas](#paso-10--ejecución-real-y-las-tres-pruebas)
13. [Paso 11 · Entrega](#paso-11--entrega)
14. [Errores que aparecieron y qué enseñan](#errores-que-aparecieron-y-qué-enseñan)
15. [Límites conocidos](#límites-conocidos)
16. [Preguntas de repaso](#preguntas-de-repaso)

---

## 0. Conceptos del módulo

### Por qué existe esto
Todo lo visto en módulos anteriores (embeddings, chunks, grafos, pgvector, routing, reranking) **asume que los datos ya están procesados**. En la práctica, el trabajo difícil es convertir datos en bruto y heterogéneos (PDFs, wikis, tickets, correos, audios) en algo utilizable. Eso es un **ETL**.

### ETL y ELT
| | Orden | Idea |
|---|---|---|
| **ETL** | Extract → Transform → Load | Se transforma *antes* de guardar. Solo llega al destino el dato limpio. |
| **ELT** | Extract → Load → Transform | Se guarda el bruto y se transforma dentro del destino. |

- ETL conviene cuando la **gobernanza** importa (se puede eliminar información sensible antes de que llegue al almacén).
- ELT conviene cuando se quiere **repetir la transformación sin volver a leer la fuente** (si un PDF se parseó mal, el bruto guardado evita pedirlo otra vez a la API).
- En RAG real es habitual un **ELTL**. Este laboratorio hace algo parecido: guarda el bruto en bronce, transforma, y carga el resultado.

### Datos estructurados, semiestructurados y no estructurados
- **Estructurados:** formato fijo (SQL, JSON con esquema).
- **Semiestructurados:** parte fija + texto libre (PDFs, HTML, tickets). Necesitan un *parser*.
- **No estructurados:** sin formato (audio, vídeo). Necesitan un procesador (transcripción…).

### Documento canónico
El **mismo formato de salida** sea cual sea el origen. Igual que abstraerse del proveedor de LLM: el resto del sistema siempre ve lo mismo.

```ts
type CanonicalDocument = {
  id: string;
  source: string;          // ruta de la fuente, ej. "fuentes/pdf/a.pdf"
  title: string;
  text: string;            // Markdown limpio
  updatedAt: Date;
  allowedGroups: string[]; // permisos de la fuente original
};
```

- `text` en **Markdown**: los LLMs lo manejan muy bien y conserva estructura (títulos, listas) con la simplicidad del texto plano.
- `source` guarda la **ruta** de la fuente para poder **trazar** de qué fichero salió un documento. El tipo (`pdf`) no bastaría: no dice cuál. Si el fichero se renombra, el upsert actualiza `source` en la misma fila porque el `id` no cambia.
- `allowedGroups` es **fundamental**: si un documento solo lo ven los directivos, su versión canónica debe reflejarlo. Si no, el RAG lo sirve a cualquiera.

### Arquitectura medallón
| Capa | Qué contiene | En este laboratorio |
|---|---|---|
| **Bronce** | Dato en bruto + metadatos de ingesta (fecha de lectura) | Carpeta `bronze/` |
| **Plata** | Dato limpio, validado y estandarizado | Tabla `canonical_documents` |
| **Oro** | Listo para consumir (chunks + embeddings) | *No se hace aquí* (es el siguiente paso de un RAG) |

Cada capa se genera a partir de la anterior.

### Idempotencia
Un proceso es **idempotente** si ejecutarlo varias veces produce el mismo resultado que ejecutarlo una. Ejemplo: si un pago falla y se reintenta, se cobra **una sola vez**. Dos ingredientes:

1. **ID estable por documento.** No puede ser el nombre del fichero ni el contenido (renombrar o editar generaría duplicados).
2. **Transacciones** (cuando una unidad de trabajo son varias escrituras): o se escribe todo o nada.

### Estrategias de carga
- **Completa:** se recarga todo; con idempotencia es lo más simple y recomendable con poco volumen. *(La que usa este laboratorio.)*
- **Incremental:** solo lo nuevo desde la última ingesta. Más eficiente, pero no detecta borrados ni ediciones y puede perder documentos en la "ventana" de tiempo.
- **CDC (Change Data Capture):** se leen los cambios (insert/update/delete) de la fuente. Lo más completo.
- **Batch vs streaming:** empieza siempre con batch.

### Validar el formato real (magic bytes)
La **extensión miente**. Se inspeccionan los primeros bytes: los PDF empiezan por `%PDF-`. Ante una discrepancia hay dos opciones: lanzar error o redirigir al pipeline correcto. Aquí se lanza error.

### Tickets y datos personales
- Un **ticket completo = un documento canónico**. Un mensaje suelto ("Lo veo bien") no significa nada sin la conversación.
- Antes de que un ticket alimente una IA hay que **anonimizar** (nombres, teléfonos).
- Ingestar datos de terceros tiene implicaciones legales (**RGPD**): consultar con jurídico.

---

## 1. Visión general

```
                         fuentes.json  (inventario: id estable, tipo, ruta, grupos)
                               │
                               ▼
   ┌────────────────────── runPipeline ──────────────────────┐
   │  por cada fuente, sin que el pipeline sepa su tipo:      │
   │                                                          │
   │  connector.extract(source) ─► RawDocument (bytes)        │
   │            │                                             │
   │            ▼                                             │
   │   bronze/<id>/<fecha>.<ext>   (copia en bruto)           │
   │            │                                             │
   │            ▼                                             │
   │  connector.transform(raw) ─► CanonicalDocument (Markdown)│
   │            │                                             │
   │            ▼                                             │
   │  load(doc) ─► INSERT ... ON CONFLICT (id) DO UPDATE      │
   └──────────────────────────────────────────────────────────┘
                               │
                               ▼
              informe.json  { loaded: [...], errors: [...] }
```

### Mapa del código

| Fichero | Responsabilidad |
|---|---|
| `src/types.ts` | Tipos y contratos (sin lógica) |
| `src/sources.ts` | Leer y validar `fuentes.json` |
| `src/connectors/read-file.ts` | `extract()` común a PDF y web |
| `src/connectors/web.ts` | HTML → Markdown |
| `src/connectors/ticket.ts` | Ticket → Markdown con datos personales enmascarados |
| `src/connectors/pdf.ts` | Validar `%PDF-` + PDF → Markdown |
| `src/connectors/index.ts` | Qué conector corresponde a cada tipo |
| `src/pii.ts` | Enmascarar nombres y teléfonos |
| `src/bronze.ts` | Guardar la copia en bruto |
| `src/db.ts` | Conexión, esquema, contar y leer documentos |
| `src/load.ts` | Upsert en Postgres |
| `src/pipeline.ts` | `runPipeline` |
| `src/main.ts` | Ejecutar todo de verdad |
| `src/export.ts` + `scripts/exportar-ejemplos.ts` | Exportar ejemplos en Markdown |
| `scripts/generar-fuentes.ts` | Generar los PDFs y el fichero trampa |
| `esquema.sql` | Tabla `canonical_documents` |

### Cumplimiento del enunciado

| Requisito | Dónde |
|---|---|
| `CanonicalDocument` | `src/types.ts` |
| `pdfConnector`, `webConnector`, `ticketConnector` con `extract()`/`transform()` | `src/connectors/` |
| Validar `%PDF-` antes del parser | `pdf.ts` → `assertIsPdf` |
| Ticket completo = un documento, `[cliente]` y `[teléfono]` | `ticket.ts` + `pii.ts` |
| Bronce con fecha de lectura | `bronze.ts` |
| Tabla con `IF NOT EXISTS` | `esquema.sql` |
| Upsert por id | `load.ts` |
| `runPipeline` con informe de errores (id, fase, mensaje) | `pipeline.ts` |
| Tres pruebas en el README | `README.md` |
| Entregable en zip sin `.env` | `empaquetar.sh` |

---

## Paso 0 · Docker y por qué no arrancaba

**Síntoma:** `docker compose up -d` no hacía nada.

**Diagnóstico:**
- Docker Desktop **sí estaba funcionando** (`docker info` respondía).
- El YAML era **válido**.
- El problema era el **nombre del fichero**: se llamaba `composer.yaml` (con una "r" de más).

Docker Compose solo busca automáticamente estos nombres: `compose.yaml`, `compose.yml`, `docker-compose.yaml`, `docker-compose.yml`. Con otro nombre responde:

```
no configuration file provided: not found
```

**Soluciones posibles:** renombrar a `compose.yaml` (la elegida), o usar siempre `docker compose -f composer.yaml up -d`.

**Lección:** cuando una herramienta "no encuentra nada", antes de sospechar de la herramienta, comprueba el nombre del fichero que espera.

El `compose.yaml` levanta Postgres con la extensión pgvector:

```yaml
services:
  db:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_USER: rag
      POSTGRES_PASSWORD: rag
      POSTGRES_DB: rag
    ports:
      - "5433:5432"     # puerto del Mac : puerto del contenedor
```

> El mapeo `5433:5432` significa: lo que conecte al puerto 5433 de tu máquina llega al 5432 de dentro del contenedor. Por eso `DATABASE_URL` usa **5433**.

También se renombró la carpeta `laboratorio-etl` (tenía un typo: `laboratrorio`). Compose usa el nombre de la carpeta como nombre del proyecto, así que antes se hizo `docker compose down`, se renombró y se volvió a levantar.

---

## Paso 1 · Preparar el proyecto

- **TypeScript estricto** (`"strict": true`), módulos ESM (`"type": "module"`), `NodeNext`.
- **Node 26.14.0** fijado con `.nvmrc` (el Node por defecto era el 20; el ejemplo del curso pedía ≥ 22). Para cambiar el valor por defecto de nvm: `nvm alias default 26`.
- **Dependencias de ejecución:**
  - `pg` → cliente de Postgres.
  - `dotenv` → leer `.env`.
  - `unpdf` → extraer texto de PDFs.
  - `cheerio` → leer y navegar HTML.
  - `turndown` → HTML a Markdown.
- **Dependencias de desarrollo:** `typescript`, `tsx` (ejecutar TS directamente), `vitest`, tipos, y `pdfkit` (solo para *generar* los PDFs de ejemplo).

**Decisiones:**
- `unpdf` en vez de `pdf-parse`: más moderno, funciona bien con ESM y es el que usa el ejemplo del curso.
- `turndown` en vez de regex: el HTML anidado (listas dentro de listas) rompe cualquier regex casera.
- `pdfkit` solo en `devDependencies`: no forma parte del pipeline.

---

## Paso 2 · Las fuentes

Todo está en `fuentes/` más el inventario `fuentes.json`:

| Tipo | Ficheros |
|---|---|
| PDF (3 reales) | `politica-privacidad`, `manual-urgencias`, `politica-retribucion-guardias` |
| PDF (trampa) | `calendario-vacunacion.pdf` → en realidad un `.txt` |
| Web (3) | `vacunacion-cachorros`, `cuidados-postoperatorio`, `citas-y-cancelaciones` (`.html`) |
| Tickets | `tickets.json` con 5 tickets inventados |

Los PDFs se **generan con un script** (`scripts/generar-fuentes.ts`, usando `pdfkit`) para que sean reproducibles. La trampa se escribe con `writeFileSync` como texto plano que empieza por `Calendario…`.

### `fuentes.json`: el inventario

```json
{ "id": "pdf-manual-urgencias", "type": "pdf",
  "path": "fuentes/pdf/manual-urgencias.pdf", "allowedGroups": ["empleados"] }
```

Esto es lo que dice la lección 2: **el primer paso real al entrar en una empresa es el inventario**. Y es el pilar de la idempotencia: **el `id` sale de aquí, no del nombre del fichero**.

**Decisiones:**
- **Una entrada por ticket** (con un campo extra `ticketId`), porque `transform()` devuelve **un** `CanonicalDocument`. Si el fichero `tickets.json` fuese una sola fuente, habría 5 documentos saliendo de un `transform()`.
- **Permisos distintos:** `retribucion-guardias` es `["directivos"]`; los HTML son `["empleados","clientes"]`; el resto `["empleados"]`.
- **Claves en inglés** (`type`, `path`, `allowedGroups`), coherentes con `CanonicalDocument`.

### Hallazgo importante sobre `unpdf`
Devuelve **texto plano sin marcas de Markdown**: los títulos (`1. Objeto`) y las viñetas (`•`) salen como líneas normales. Esto obliga a reconstruir la estructura (Paso 7). El PDF guarda **posiciones, no estructura**.

---

## Paso 3 · Los tipos y contratos

`src/types.ts` no tiene lógica: define las formas de los datos que viajan entre fases.

```ts
type Source = { id; type; path; allowedGroups; ticketId? };

type RawDocument = {
  source: Source;
  data: Buffer;        // bytes en bruto
  readAt: Date;        // cuándo se leyó
  modifiedAt: Date;    // última modificación del origen
};

interface Connector {
  extract(source: Source): Promise<RawDocument>;
  transform(raw: RawDocument): Promise<CanonicalDocument>;
}

type Phase = "extract" | "transform" | "load";
type PipelineError = { sourceId: string; phase: Phase; message: string };
type PipelineReport = { loaded: LoadedDocument[]; errors: PipelineError[] };
```

### Decisiones de diseño (muy preguntables)

1. **`extract()` devuelve bytes (`Buffer`), no texto.** Un PDF es binario y bronce debe guardar *la copia exacta*. Así `extract` es igual para todos los tipos; la interpretación es cosa de `transform`.
2. **La validación `%PDF-` va al principio de `transform()`**, no en `extract()`. El enunciado dice "antes de pasarlo al parser", y el parser está en `transform`. Consecuencia: la trampa **falla en `transform`** y su copia en bruto **sí queda en bronce**. Coincide con la idea de ELT: guardar el bruto permite repetir la transformación.
3. **Todo es asíncrono** (`Promise`): leer ficheros y `unpdf` lo son.
4. **`modifiedAt` en `RawDocument`:** de ahí sale el `updatedAt` del documento. En PDF/web es la fecha del fichero; en tickets, el `updatedAt` del propio ticket.
5. **Interfaz y no clase abstracta:** los conectores comparten *forma*, no código. Es el **principio de segregación de interfaces** (la "I" de SOLID), sin herencia innecesaria.

---

## Paso 4 · Leer y validar `fuentes.json`

`src/sources.ts` tiene dos funciones:

- **`parseSources(data: unknown): Source[]`** — pura (no toca el disco), valida y tipa. Por eso se testea fácilmente.
- **`loadSources(path)`** — lee el fichero, hace `JSON.parse` y llama a la anterior.

Qué valida:
- Que sea una lista y cada elemento un objeto.
- `id` no vacío y **sin repetir** (dos ids iguales se pisarían en la base de datos).
- `type` ∈ {`pdf`, `web`, `ticket`}.
- `path` presente.
- `allowedGroups`: lista **no vacía** de textos (un documento sin grupos no lo vería nadie: casi seguro un olvido).
- Los tickets necesitan `ticketId`.

**Decisiones:**
- **Validación a mano en vez de Zod.** Son cinco reglas; una dependencia más no aporta. Con un esquema grande, Zod compensaría.
- **Un solo error con todos los problemas** (`fuente #2: ...`), para corregir el fichero de una pasada.
- Los campos desconocidos **se descartan**, para que el resto del código solo vea la forma de `Source`.
- No comprueba que los ficheros existan: eso es un fallo de `extract()`.

---

## Paso 5 · Conector web

`src/connectors/web.ts`:

```ts
const $ = cheerio.load(raw.data.toString("utf-8"));
$("script, style, nav, header, footer, aside, noscript").remove();   // ruido
const title = $("h1").first().text().replace(/\s+/g, " ").trim();    // título
if (title === "") throw new Error("La página no tiene un <h1> con el título");
const content = $("main").length > 0 ? $("main").first() : $("body");
const text = markdown.turndown(content.html() ?? "").trim();
```

- **`cheerio`** navega el HTML (como jQuery); **`turndown`** convierte HTML a Markdown (`<h1>`→`#`, `<li>`→`-`).
- El título sale del primer `<h1>`; **sin `<h1>` hay error** (sin título no hay documento válido).
- `updatedAt` = fecha de modificación del fichero.

### Un detalle de turndown
Por defecto escribe las listas con tres espacios (`-   texto`, `1.  texto`). Es válido pero feo. Se añadió una **regla propia** para `<li>`:

```ts
converter.addRule("tidyListItem", {
  filter: "li",
  replacement(content, node) { /* marcador "- " o "N. " según el padre sea UL u OL */ },
});
```

### `read-file.ts`
Es el `extract()` común a PDF y web: `readFile` + `stat` en paralelo (`Promise.all`) y devuelve el `RawDocument`. Se separó porque **dos conectores reales lo usan** (no es sobreingeniería).

### Inyección de la carpeta base
`createWebConnector(baseDir)` recibe la carpeta desde la que se resuelven las rutas. En los tests se usa una carpeta temporal; en producción, la raíz del proyecto. Es **inyección de dependencias sin framework**.

---

## Paso 6 · Conector de tickets y enmascarado de datos personales

### `src/pii.ts` (funciones puras)

**Teléfonos** — una expresión regular que busca entre **9 y 14 dígitos** con un único separador (espacio, punto o guion) entre ellos y un `+` inicial opcional:

```ts
/(?<![\p{L}\p{N}])\+?\d(?:[\s.\-]?\d){8,13}(?![\p{L}\p{N}])/gu
```

Cubre `612 345 678`, `698-765-432`, `+34 655 11 22 33`, `677889900`, `644.555.321`. **No** toca horas (`10:00`), fechas (`2026-11-03`, 8 dígitos) ni "24 horas".

**Nombres** — se conocen sin modelo de IA: están en el campo `author`. Para cada cliente se enmascaran el nombre completo y **cada palabra suelta** (por eso `Hola Marta` también se cubre). Detalles importantes:
- **De más larga a más corta:** `Marta Ibáñez` se sustituye entera antes de mirar `Marta` e `Ibáñez`; si no, quedaría `[cliente] Ibáñez`.
- **Palabras enteras:** `Ana` no se enmascara dentro de `banana`.
- **`\p{L}` (Unicode) en vez de `\b`:** `\b` de JavaScript no entiende acentos ni la ñ.
- **Partículas** (`de`, `la`, `del`…) **no se enmascaran** (en `Ana de la Cruz` destrozarían cualquier texto).
- Se escapan los caracteres especiales de regex del nombre.

### `src/connectors/ticket.ts`

- **`extract()`:** lee `tickets.json` y se queda con el ticket cuyo `id` coincide con `source.ticketId`. En bronce se guarda **solo ese ticket**.
- **`transform()`:**
  1. Parsea y **valida la forma** del ticket (campos, fecha, mensajes).
  2. Deduce los clientes: autores distintos de `Soporte`.
  3. Enmascara cada mensaje.
  4. Genera un único documento con cabecera y conversación.

Resultado real (TK-1003):

```markdown
# Ticket TK-1003

- Producto: Urgencias
- Estado: closed
- Cliente: [cliente]
- Fecha: 2026-11-14

## Conversación

**Cliente:** Mi cachorro se ha comido una tableta de chocolate. Soy [cliente], llámenme al [teléfono] por favor.

**Soporte:** [cliente], traiga ahora mismo a su cachorro. ...
```

**Por qué un ticket = un documento:** un mensaje aislado pierde el significado. Trocear conversaciones degrada el retrieval.

**Límites del enfoque (conviene saberlos):**
- El personal de la clínica (`Soporte`) es configurable: `createTicketConnector(baseDir, staffAuthors)`. Si un empleado firmara con su nombre, se trataría como cliente.
- Un nombre de un **tercero** citado en el texto (`mi vecina Rosa`) no se detecta sin un modelo.
- Un cliente con un nombre muy corto o común puede **sobre-enmascarar** alguna palabra (es el lado seguro).

---

## Paso 7 · Conector de PDF

### Validación de formato

```ts
const PDF_MAGIC = "%PDF-";
function assertIsPdf(data: Buffer) {
  if (data.subarray(0, 5).toString("latin1") !== PDF_MAGIC) {
    throw new Error(`El fichero no es un PDF válido: no empieza por "%PDF-" (empieza por "...")`);
  }
}
```

- Se llama **antes** del parser, al principio de `transform()`.
- El mensaje muestra solo los primeros 12 bytes y sustituye los no imprimibles por `?`, para **no volcar un binario** en un log.
- Distingue mayúsculas (`%pdf-` no vale).

### De texto plano a Markdown: `pdfTextToMarkdown`

Como `unpdf` devuelve líneas sueltas, se reconstruye la estructura con reglas:

| Regla | Efecto |
|---|---|
| Líneas antes del primer encabezado numerado | **Título** → `# ...` (unidas, por si es largo) |
| Línea tipo `1. Objeto` (`/^\d+(\.\d+)*\.?\s+\S/`) | `## 1. Objeto` |
| Línea que empieza por `•` | `- ...` (las viñetas seguidas forman una lista) |
| Línea que **no** termina en `. : ; ! ?` | Se **une** a la siguiente (era la misma frase partida por el ancho de página) |
| `bate-` + `ría` (guion + minúscula) | `batería` (palabra cortada) |

### Por qué hace falta (la idea clave)
Un PDF **no codifica semántica sino posición**: guarda las coordenadas de cada carácter, no "esto es un título". Problemas típicos: columnas mezcladas, cabeceras y pies dentro del texto, palabras cortadas, imágenes perdidas.

Espectro de complejidad: solo texto → texto con tablas/columnas → texto con imágenes (OCR). **No existe un parser universal**; en proyectos reales se definen varias configuraciones, se valida cada resultado y se prueba otra si no sale bien.

### Validación con hechos conocidos
Los tests de los PDFs reales siguen la idea de `check_known_facts` de los apuntes: en lugar de comparar el Markdown completo, **buscan frases y estructuras concretas** que sabemos que deben aparecer (`"## 3. Golpe de calor\n\nSe traslada al animal"`). Si el parser pierde una página o mezcla texto, se detecta. *"Docling no comprueba si la conversión ha salido bien: solo lo sabemos porque escribimos qué tenía que salir."*

### Límites de la heurística
Vale porque **los PDFs los generamos con estructura conocida** (una columna, secciones numeradas). No sirve para columnas, tablas o escaneados: ahí harían falta Docling, OCR o un LLM multimodal (que cuesta tokens). Si un PDF no tiene texto extraíble, `transform` lanza un error que menciona el OCR.

---

## Paso 8 · Bronce y carga en Postgres

### Bronce (`src/bronze.ts`)

Guarda los bytes **exactos** en `bronze/<id de la fuente>/<fecha de lectura>.<extensión>`:

```
bronze/pdf-manual-urgencias/2026-12-26T09-37-19-164Z.pdf
```

- **No es idempotente a propósito:** cada ejecución añade un fichero. Bronce es un **histórico** de qué se leyó y cuándo. La idempotencia es propiedad de la capa plata.
- La fecha se formatea sin `:` ni `.` para que sea un nombre de fichero válido.
- **Seguridad:** el `id` viene de un fichero editable a mano, así que se **sanea** (`[^\w.-]` → `_`) y un id formado solo por puntos (`.`/`..`) también se neutraliza. Así no se puede escribir fuera de `bronze/` (*path traversal*).

### El esquema (`esquema.sql`)

```sql
CREATE TABLE IF NOT EXISTS canonical_documents (
  id             TEXT PRIMARY KEY,
  source         TEXT        NOT NULL,
  title          TEXT        NOT NULL,
  text           TEXT        NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL,
  allowed_groups TEXT[]      NOT NULL,
  ingested_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

- `IF NOT EXISTS` → se puede ejecutar siempre sin error ni pérdida de datos.
- **`PRIMARY KEY` sobre `id`** → es lo que permite `ON CONFLICT (id)`.
- `ALTER TABLE ... DROP CONSTRAINT IF EXISTS` (al final del fichero) → quita el `CHECK` que tenía `source` antes. Hace falta porque `IF NOT EXISTS` no modifica una tabla ya creada.
- `TEXT[]` → array nativo de Postgres para los grupos.
- `ingested_at` → cuándo se cargó por última vez.

### El upsert (`src/load.ts`) — el corazón de la idempotencia

```sql
INSERT INTO canonical_documents (id, source, title, text, updated_at, allowed_groups)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (id) DO UPDATE SET
  source = EXCLUDED.source, title = EXCLUDED.title, text = EXCLUDED.text,
  updated_at = EXCLUDED.updated_at, allowed_groups = EXCLUDED.allowed_groups,
  ingested_at = now()
```

- Si el `id` **no existe** → inserta. Si **existe** → actualiza esa fila.
- `EXCLUDED` = la fila que se intentó insertar.
- Los valores van como **parámetros** (`$1…`), nunca concatenados: evita inyección SQL.
- **No hace falta transacción explícita:** un único `INSERT` es atómico. Con varios chunks por documento (la lección 4) sí haría falta.

### `db.ts`
`createPool` (con `searchPath` opcional), `applySchema`, `countDocuments` (Postgres devuelve `count` como **texto** → `Number(...)`) y `getDocument`.

### Tests de integración
Cada ejecución crea un **esquema temporal aleatorio** (`etl_test_<hex>`), ejecuta ahí el `esquema.sql` y lo **borra al terminar**. Así no tocan tus datos reales. Para eso `createPool` usa la opción `-c search_path=...`. Se ejecutan con `npm run test:integracion`; los unitarios (`npm test`) no necesitan Docker.

---

## Paso 9 · `runPipeline` y `main.ts`

### `src/pipeline.ts`

```ts
export async function runPipeline(sources: Source[], deps: PipelineDeps): Promise<PipelineReport>
// deps = { connectors: Record<SourceType, Connector>, writeBronze, load }
```

Por cada fuente:

```ts
const raw = await inPhase("extract", async () => {
  const extracted = await connector.extract(source);
  await deps.writeBronze(extracted);          // bronce ANTES de transformar
  return extracted;
});
const doc = await inPhase("transform", () => connector.transform(raw));
await inPhase("load", () => deps.load(doc));
```

- `inPhase` envuelve cada fase y, si falla, relanza un `PhaseError` **etiquetado con la fase**.
- El bucle principal captura el error, lo anota (`{ sourceId, phase, message }`) y **sigue con la siguiente fuente**. Un fallo nunca detiene las demás.
- **El pipeline no sabe qué tipo es cada fuente:** solo hace `deps.connectors[source.type]`.

### Decisiones
- **Dependencias inyectadas** (inversión de dependencias, la "D" de SOLID): los tests usan conectores falsos y se ejecutan en milisegundos, sin disco ni base de datos.
- **Bronce dentro de la fase `extract`:** el enunciado solo admite tres fases. Un fallo al guardar el bruto se informa como `extract` con el mensaje `no se pudo guardar la copia en bronce: ...`.
- **Orden clave:** extract → bronce → transform → load. Si `transform` falla, **la copia en bruto ya está guardada** (por eso la trampa deja rastro en bronce).
- `createConnectors(baseDir)` (`connectors/index.ts`) es el **único sitio** que sabe qué conector va con cada tipo.

### `src/main.ts`
Lee `DATABASE_URL`, carga las fuentes, aplica el esquema, ejecuta el pipeline, escribe `informe.json` e imprime un resumen. Resuelve todas las rutas **desde la raíz del proyecto** (se ejecute desde donde se ejecute). Termina con código 0 aunque haya errores de fuente (la trampa falla *a propósito*); solo sale con 1 ante un fallo global (p. ej. falta `DATABASE_URL`).

---

## Paso 10 · Ejecución real y las tres pruebas

Con `npm run pipeline` partiendo de la tabla vacía.

### Prueba 1 · Dos ejecuciones seguidas

| Ejecución | Fuentes | Cargados | Errores | Filas en la tabla |
|---|---|---|---|---|
| 1 | 12 | 11 | 1 | **11** |
| 2 | 12 | 11 | 1 | **11** |

Reparto: 3 `pdf`, 3 `web`, 5 `ticket`. La segunda ejecución **actualiza** (cambia `ingested_at`) pero no añade filas. En `bronze/` sí aparece una copia nueva por ejecución.

### Prueba 2 · El fichero trampa

```
pdf-calendario-vacunacion [transform]: El fichero no es un PDF válido:
no empieza por "%PDF-" (empieza por "Calendario d")
```

- Falla en **`transform`** (no en `extract`: leer bytes funciona).
- Las otras **11** fuentes se cargan igualmente.
- La copia en bruto queda en `bronze/pdf-calendario-vacunacion/`.

### Prueba 3 · Renombrar un PDF

Se renombró `manual-urgencias.pdf` → `urgencias-v2.pdf` y se cambió **solo el `path`** en `fuentes.json` (el `id` no se tocó). Resultado: siguen **11 filas**, misma fila `pdf-manual-urgencias`, mismo título. Después se revirtió todo.

> **Por qué funciona:** el id sale del inventario, no del fichero. Si el id se calculara a partir del nombre del fichero (o del contenido), aparecería un documento nuevo y quedaría el antiguo huérfano.

### Exportación de ejemplos
`npm run exportar` lee de Postgres un documento de cada tipo y los escribe en `ejemplos/` con una cabecera (*front matter*) de metadatos:

```markdown
---
id: ticket-TK-1003
source: fuentes/tickets.json
title: "Ticket TK-1003 - Urgencias"
updatedAt: 2026-11-14T23:05:00.000Z
allowedGroups: ["empleados"]
---

# Ticket TK-1003
...
```

---

## Paso 11 · Entrega

`empaquetar.sh` crea `../laboratorio-etl.zip` y comprueba que:
- **no** contiene `.env`, `node_modules`, `.venv`, `bronze/`, `.git` (ni estos apuntes),
- **sí** contiene `compose.yaml`, `esquema.sql`, `fuentes.json`, `fuentes/`, el código, el README, `informe.json` y un ejemplo de cada tipo,
- `ejemplos/` e `informe.json` no tienen nada parecido a un teléfono.

Al terminar: `docker compose down` (apaga el contenedor; **borra los datos** porque no hay volumen). Se recuperan ejecutando `npm run pipeline` otra vez.

---

## Errores que aparecieron y qué enseñan

| Qué pasó | Causa | Lección |
|---|---|---|
| Docker "no arrancaba" | El fichero se llamaba `composer.yaml` | Comprobar primero el nombre que la herramienta espera |
| Un test fallaba con `"Calendario d"` | Yo esperaba 13 caracteres y se muestran 12 | Un test que falla puede estar mal escrito; leer el mensaje antes de tocar el código |
| Un test de bronce fallaba por `..` | La aserción era demasiado estricta (`.._.._escapada` es una carpeta segura) | Pero al revisarlo apareció un **hueco real**: un id `..` exacto sí podía escapar de `bronze/` |
| `turndown` escribía `-   texto` | Su regla por defecto usa tres espacios | Comprobar la salida real de una librería antes de darla por buena |
| `unpdf` no marcaba títulos | Un PDF guarda posiciones, no estructura | Hace falta reconstruir la estructura (o usar una herramienta más potente) |

---

## Límites conocidos

- La conversión de PDF solo es fiable para PDFs de **una columna con secciones numeradas**. Para columnas, tablas o escaneados: Docling, OCR o LLM multimodal.
- Una frase que termine justo en el salto de línea de la página se parte en dos párrafos (inofensivo).
- El enmascarado de nombres solo conoce los `author`; no detecta terceros citados ni nombres que no estén en el campo.
- Carga **completa** (no incremental ni CDC): no detecta ficheros **borrados** de las fuentes (la fila antigua seguiría en la tabla).
- No hay capa **oro** (chunks y embeddings): sería el siguiente paso para un RAG.

---

## Preguntas de repaso

1. ¿Qué diferencia hay entre ETL y ELT? ¿Cuál se parece más a lo que hace este laboratorio y por qué?
2. ¿Qué contiene cada capa del medallón y cuál es cada una en este proyecto?
3. ¿Por qué el `id` del documento sale de `fuentes.json` y no del nombre del fichero? ¿Qué pasaría con el contenido como id?
4. ¿Qué dos condiciones hacen idempotente una carga? ¿Cuál de las dos se aplica aquí y por qué la otra no hace falta?
5. Explica qué hace `ON CONFLICT (id) DO UPDATE` y qué papel juega la `PRIMARY KEY`.
6. ¿Por qué `extract()` devuelve bytes y no texto?
7. ¿En qué fase falla el fichero trampa y por qué en esa y no en otra? ¿Qué quedaría en bronce?
8. ¿Qué son los *magic bytes*? ¿Con qué empieza un PDF?
9. ¿Por qué un PDF "no tiene estructura" y qué problemas provoca al extraer su texto?
10. ¿Por qué se usa `\p{L}` y no `\b` en las expresiones regulares de nombres?
11. ¿Por qué se enmascaran primero los nombres más largos?
12. ¿Por qué un ticket completo es un único documento canónico?
13. ¿Qué ventaja tiene pasar `connectors`, `writeBronze` y `load` a `runPipeline` como parámetros?
14. Si un fallo en una fuente detuviera el pipeline entero, ¿qué problema habría? ¿Cómo se evita?
15. ¿Por qué bronce no es idempotente y plata sí?
16. ¿Qué limita a la carga completa frente a CDC? ¿Qué tipo de cambio en las fuentes no detecta este laboratorio?
17. ¿Para qué sirve `allowedGroups` y qué riesgo habría si se perdiera en la transformación?
18. ¿Cómo comprobarías que un parser de PDF no ha perdido una página? (pista: *hechos conocidos*)

### Respuestas breves
1. ETL transforma antes de cargar; ELT carga el bruto y transforma después. Este laboratorio guarda el bruto (bronce), transforma y carga: se parece a un **ELTL**.
2. Bronce = `bronze/`; plata = `canonical_documents`; oro = chunks/embeddings (no hecho).
3. Porque renombrar o editar un fichero cambiaría el id y se crearía un duplicado. El inventario da un id **estable**.
4. Id estable y transacciones. Aquí se aplica el id estable; no hace falta transacción porque cada documento es **una fila** y un `INSERT` es atómico.
5. Si el `id` ya existe actualiza esa fila; si no, inserta. La `PRIMARY KEY` es lo que define qué es "ya existe" y garantiza que no haya dos filas con el mismo id.
6. Porque un PDF es binario y bronce debe guardar la copia exacta; así `extract` es igual para todos los tipos.
7. En `transform`, porque la validación `%PDF-` va antes del parser, que está en `transform`. Quedaría la copia en bruto en bronce.
8. Los primeros bytes que identifican el formato real. Un PDF empieza por `%PDF-`.
9. Guarda coordenadas de caracteres, no semántica. Provoca columnas mezcladas, cabeceras/pies en medio del texto, palabras cortadas y pérdida de imágenes.
10. `\b` no entiende letras con acentos ni la ñ; `\p{L}` es Unicode.
11. Para que `Marta Ibáñez` se sustituya entera y no quede `[cliente] Ibáñez`.
12. Un mensaje aislado no significa nada; trocear la conversación degrada el retrieval.
13. Se pueden usar versiones falsas en los tests (rápidos, sin disco ni BD) y se cambia el comportamiento sin tocar el pipeline.
14. Un solo documento malo impediría cargar los demás. Se evita capturando el error por fuente, anotándolo y siguiendo.
15. Bronce es un histórico (una copia por lectura); plata guarda el estado actual identificado por `id` y se actualiza.
16. No detecta **borrados** ni se entera de qué cambió: recarga todo. (CDC sí lee insert/update/delete.)
17. Define quién puede ver el documento. Si se perdiera, el RAG serviría información restringida a cualquiera.
18. Escribiendo antes frases/estructuras que **deben** aparecer en el Markdown y comprobándolas con tests.

---

## Comandos de referencia

```bash
nvm use                       # Node 26 (lee .nvmrc)
npm install
cp .env.example .env
docker compose up -d          # Postgres en el puerto 5433
npm run pipeline              # ejecutar el ETL → informe.json y bronze/
npm run exportar              # ejemplos/ desde la base
npm test                      # unitarios (sin Docker)
npm run test:integracion      # contra Postgres (esquema temporal)
npm run test:todo             # typecheck + todos los tests
bash probar.sh                # repite las 3 pruebas del enunciado y dice si pasan
sh empaquetar.sh              # crear ../laboratorio-etl.zip
docker compose down           # apagar al terminar (borra los datos)
```
