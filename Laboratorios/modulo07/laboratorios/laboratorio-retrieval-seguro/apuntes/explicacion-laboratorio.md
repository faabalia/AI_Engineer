# Laboratorio de retrieval seguro: explicación para estudiar

## 1. Qué problema resuelve

Un RAG responde con lo que encuentra en una base de conocimiento. Si esa base está mal preparada, aparecen tres problemas:

| Problema | Consecuencia | Solución en el laboratorio |
|---|---|---|
| Datos personales dentro | Acaban en la base de datos, en los embeddings y en el LLM | Enmascarar al leer |
| Documentos repetidos | El top-k se llena de copias y queda menos información útil | Huella y Jaccard |
| Sin permisos | Cualquiera recibe documentos confidenciales | `allowed_groups` filtrado en el SQL |

La idea central: **la calidad y la seguridad se deciden en la ingesta y en el retrieval, no en el prompt.** Lo que no sale de la base de datos no se puede filtrar al usuario, por mucho que alguien intente engañar al modelo.

## 2. Conceptos

- **ETL:** extraer (leer las fuentes), transformar (limpiar, deduplicar, trocear) y cargar (Postgres).
- **Arquitectura medallón:** bronce es la copia en bruto (`bronze/`), plata el documento limpio (`canonical_documents`) y oro lo que se consulta (`chunks`).
- **Documento canónico:** un formato único para todo, venga de la wiki, de Drive o de un ticket. El resto del código no necesita saber el origen.
- **Chunk:** el fragmento que se indexa. Un documento entero mezcla temas y su embedding queda difuso.
- **Embedding:** lista de números (1024 aquí) que representa el significado. Textos parecidos dan vectores cercanos.
- **Idempotencia:** ejecutar dos veces da el mismo resultado que ejecutar una.

## 3. El recorrido

```
fuentes.json
   │  leer
   ▼
maskPersonalData ──► bronze/
   │
   ▼
normalizeText ──► fingerprint ──► ¿repetido? ──► ignorar y anotar
   │
   ▼
canonical_documents ──► splitByHeadings ──► embeddings ──► chunks
                                                             │
                      pregunta + grupos ──► búsqueda ◄───────┘
```

## 4. Construcción paso a paso

### Paso 1. Preparación

Postgres con pgvector en Docker (puerto 5433), TypeScript estricto y Vitest.

- **Por qué pgvector:** guarda vectores, texto y permisos en la misma tabla, así que un solo `SELECT` busca y filtra. Con una base vectorial aparte habría que sincronizar permisos entre dos sistemas.
- **Por qué `process.loadEnvFile()`:** Node ya lee el `.env`; sobra una dependencia.

### Paso 2. Las fuentes

11 documentos Markdown, 4 tickets y `fuentes.json`, con trampas puestas a propósito: un duplicado exacto, un casi duplicado, un documento restringido, datos personales inventados y un texto sucio.

- **Por qué inventar las trampas:** si sabes qué debe salir, puedes comprobar que sale.
- **Por qué `updatedAt` en `fuentes.json`:** la fecha del fichero cambia al copiarlo o descomprimirlo.
- **Id estable:** no depende del contenido; así un documento cambiado se actualiza en lugar de duplicarse.

### Paso 3. Privacidad (`pii.ts`)

Tres expresiones regulares: correo, DNI y teléfono.

- **Por qué lo primero y antes de `bronze/`:** un dato que entra se copia a muchos sitios (bronce, tablas, embeddings, logs, API externa). Borrarlo después es mucho más caro que no dejarlo pasar. Es la *minimización* del RGPD.
- **Por qué enmascarar y no borrar la frase:** el contexto sigue siendo útil (`llamadme al [TELEFONO]`).
- **Equilibrio:** si la regex es laxa, se escapan datos; si es agresiva, rompe importes como `18.000 euros`. Por eso hay tests en las dos direcciones.
- **Detalle:** en un JSON en bruto, el salto de línea se escribe `\n`. En `\n612345678` la `n` queda pegada al número y no se detecta. Se enmascara cada campo ya parseado.

### Paso 4. Normalización y huella

`normalizeText` quita caracteres invisibles, guiones de corte, tabuladores, espacios y saltos de más.

- **Por qué regex y no un LLM:** tiene que ser determinista y gratis. Un LLM puede cambiar palabras.
- **Por qué importa el orden:** primero se unifican saltos y se quitan invisibles; si no, las reglas siguientes no ven los `-\n`.

`fingerprint` es el SHA-256 del texto normalizado.

- **Por qué normalizar antes:** un espacio de más cambiaría todo el hash.
- **Por qué solo el contenido:** hay que detectar la misma política en la wiki y en Drive. Con el origen dentro, darían hashes distintos.

### Paso 5. Casi duplicados (`similarity.ts`)

El hash no sirve si cambia una coma. Se usan **shingles** (ventanas de 5 palabras seguidas) y **Jaccard**:

```
J(A, B) = |A ∩ B| / |A ∪ B|
```

Ejemplo con k = 3: «puedes devolver una bici hoy» da `puedes devolver una`, `devolver una bici` y `una bici hoy`.

**Cuánto pesa un cambio:** una palabra cambiada altera hasta 5 shingles. Con dos cambios y N shingles, J ≈ (N − 10) / (N + 10). Para llegar a 0,9 hacen falta unas 190 palabras. Nuestra política tiene unas 300 y da 0,937.

- **Por qué el casi duplicado se carga y el exacto no:** el exacto no aporta nada. El casi duplicado puede ser una versión nueva; decide una persona.

### Paso 6. Chunking (`chunking.ts`)

Un chunk por sección. Los tickets no tienen títulos y son un único chunk.

- **Por qué por títulos:** el autor ya separó los temas. Cortar cada N caracteres parte frases.
- **Por qué repetir la ruta de títulos:** «se revisan cada enero» no dice qué se revisa; «Bandas salariales > Revisión» sí.
- **Por qué el ticket entero:** un mensaje como «Tráelo a recepción» no significa nada solo.

### Paso 7. Documentos canónicos

`sources.ts` lee, `plan.ts` decide, `db.ts` escribe e `ingest.ts` lo une.

- **Por qué separar decidir de escribir:** `plan.ts` es una función sin base de datos, fácil de probar. Además, para saber el permiso de un duplicado hay que haber visto todas las copias.
- **Duplicado con permisos distintos:** gana el más restrictivo. Ante la duda, se cierra (*fail closed*).
- **Si una fuente falla, se aborta todo:** si no se lee la copia restringida, la abierta quedaría visible.
- **Carga completa:** la tabla queda igual que las fuentes, incluidos los borrados. Con pocos documentos es lo más simple.
- **Transacción:** o se aplica todo o nada.

### Paso 8. Chunks y embeddings (`chunks.ts`, `embeddings.ts`)

- **`tsv` como columna generada:** Postgres la recalcula sola; no puede quedar desfasada.
- **Índice GIN:** índice invertido (palabra → filas) para la búsqueda por palabras.
- **Actualización quirúrgica:** se comparan los chunks esperados con los guardados y solo se regeneran los distintos. Ahorra dinero.
- **Embeddings antes de la transacción:** no se deja la base de datos esperando a la red, y si la API falla no se escribe nada.
- **Permisos sin recalcular:** el vector depende del texto, no de quién lo ve.
- **`encoding_format: "float"`:** con el formato por defecto, el proxy del curso devuelve vectores que no sirven.

### Paso 9. Búsqueda y permisos (`search.ts`)

**Densa:** ordena por distancia coseno (`<=>`). Entiende sinónimos: «sueldo» encuentra «salario».

**Palabras clave:** `tsv @@ consulta` y `ts_rank`. Es exacta y barata (sin API), pero no entiende sinónimos.

**El filtro va dentro del SQL:**

```sql
SELECT ... FROM chunks
WHERE allowed_groups && $2::text[]     -- primero se filtra
ORDER BY embedding <=> $1::vector
LIMIT $3;                              -- después se corta
```

- **Si se filtrara después del top-k:** pides 3, los 3 son restringidos y el usuario recibe 0, aunque hubiera buenos resultados permitidos.
- **En las dos búsquedas:** filtrar solo una deja la otra abierta.
- **Nunca en el prompt:** «no respondas sobre salarios» se puede saltar.
- **`$1`, `$2`:** parámetros; la pregunta nunca se concatena en el SQL (evita inyección).

`syncPermissions` actualiza documento y chunks en una transacción. La siguiente ingesta restaura `fuentes.json`, que es el origen de la verdad.

### Paso 10. Pruebas y entrega

`npm run pruebas` hace las cuatro pruebas desde cero. `empaquetar.sh` crea el zip y comprueba que la clave no va dentro.

## 5. Lo que salió mal o sorprendió

**La consulta de la pista perdía palabras.** `plainto_tsquery` reduce cada palabra a su raíz; `to_tsquery` vuelve a reducir la raíz, y ya no coincide. Fallaban 15 de 381 palabras. Se arregla con `::tsquery`, que no reprocesa. *Lección: una pista también se comprueba.*

**«Salario» quedaba el octavo.** `ts_rank` no sabe que una palabra es rara, y «sala» se reduce a `sal`, así que todas las secciones que hablan de la sala puntúan como la que habla del salario. *Lección: la búsqueda por palabras de Postgres no es BM25.*

**El comando que no hacía nada.** Un `!` delante, en zsh, invierte el resultado; los `&&` siguientes no se ejecutaban. El `!` era solo para escribirlo dentro de Claude Code.

## 6. Cómo se probó

- **Unitarios (70):** funciones puras, sin Docker ni clave.
- **Integración (27):** contra Postgres real, en esquemas temporales y con **embeddings simulados**. Son deterministas y gratis, y permiten fijar las distancias.
- **Real:** la ingesta y las búsquedas contra el proxy.

Un test debe poder fallar: el de privacidad usa detectores distintos de los del código, y la tabla de privacidad comprueba que los datos sí están en `fuentes/`.

## 7. Qué mejoraría

- Combinar las dos búsquedas con **RRF** (sumar posiciones, no puntuaciones).
- Un umbral de distancia para poder contestar «no lo sé».
- **Row Level Security** de Postgres, para que el permiso no dependa de acordarse del `WHERE`.
- Guardar el modelo de cada embedding y regenerar si cambia.
- MinHash para comparar miles de documentos.

## 8. Preguntas de repaso

1. **¿Por qué se enmascara antes de `bronze/`?** Porque todo lo posterior se copia de ahí; limpiando en la entrada, el resto queda limpio.
2. **¿Qué pasa si la huella incluye el origen?** La copia de Drive no se detecta como duplicada.
3. **¿Hash o Jaccard para una coma cambiada?** Jaccard: el hash cambia por completo.
4. **¿Por qué no filtrar permisos tras el top-k?** Puedes quedarte con menos resultados o ninguno, habiendo buenos permitidos.
5. **¿Qué hace `&&` entre arrays?** Es cierto si tienen algún elemento en común.
6. **¿Hay que recalcular embeddings al cambiar permisos?** No; el texto no cambió.
7. **¿Qué evita la transacción al actualizar chunks?** Un documento con chunks a medias o mezclados.
8. **¿Cuándo gana la búsqueda por palabras?** Con códigos, nombres o términos exactos.
9. **¿Por qué la densa siempre devuelve algo?** Ordena por cercanía y corta en k; no hay mínimo.
10. **¿Qué es la idempotencia aquí?** Repetir la ingesta genera 0 embeddings y no cambia filas.
