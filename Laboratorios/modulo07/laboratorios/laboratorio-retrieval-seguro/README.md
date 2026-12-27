# Laboratorio: retrieval seguro (Gimnasio Pulso)

Ingesta de una base de conocimiento (documentos y tickets) a Postgres con pgvector, sin duplicados ni datos personales, y búsqueda que solo devuelve lo que cada grupo puede ver. TypeScript.

## Cómo ejecutarlo

Requisitos: Docker y Node 22 o superior (probado con 26.14.0, ver `.nvmrc`).

```bash
docker compose up -d
npm install
cp .env.example .env
```

En `.env`: la clave del curso, `OPENAI_BASE_URL=https://ai.commitacademy.io/v1`, `MODELO_EMBEDDING=embed` y `DATABASE_URL=postgresql://rag:rag@localhost:5433/rag`.

| Comando | Qué hace |
|---|---|
| `npm run ingest` | Ingesta y escribe `informe.json` |
| `npm run search -- "pregunta" empleados 3` | Búsqueda densa y por palabras clave. Grupos separados por comas |
| `npm run permissions -- drive-bandas-salariales empleados` | `syncPermissions` |
| `npm run pruebas` | **Vacía las tablas**, repite la ingesta y escribe `resultados.md` |
| `npm test` | Tests unitarios (sin Docker ni clave) |
| `npm run test:integracion` | Tests con Postgres y embeddings simulados, en esquemas temporales |

Al terminar: `docker compose down`.

## Recorrido

```
fuentes.json → maskPersonalData → bronze/ → normalizeText → huella
  → canonical_documents → splitByHeadings → embeddings → chunks
```

| Fichero en `src/` | Responsabilidad |
|---|---|
| `pii.ts` | `maskPersonalData` |
| `normalize.ts`, `fingerprint.ts`, `similarity.ts` | `normalizeText`, `fingerprint`, `shingles`, `jaccard` |
| `chunking.ts`, `chunks.ts` | `splitByHeadings` y actualización de chunks |
| `sources.ts`, `plan.ts`, `db.ts`, `ingest.ts` | Lectura, deduplicación y carga |
| `embeddings.ts` | Llamada a la API, con `encoding_format: "float"` |
| `search.ts` | `searchChunks`, `keywordSearch`, `syncPermissions` |

## Criterio de la huella: solo el contenido

La huella es el SHA-256 del texto normalizado, **sin el origen**. El caso a detectar es la misma política en la wiki y en Drive: si el origen entrara en el hash, las dos copias tendrían huellas distintas y se cargarían ambas.

Como consecuencia, dos copias idénticas pueden tener permisos distintos. Se conserva la primera según el orden de `fuentes.json`, con **el permiso más restrictivo** de todas (`src/groups.ts`), y queda anotado en el informe.

## Resultado de las cuatro pruebas

Salida completa en [`resultados.md`](resultados.md); informe de la ingesta en [`informe.json`](informe.json): 14 documentos, 40 chunks, 1 duplicado ignorado y 1 par casi duplicado.

### 1. Privacidad

| Se busca | En fuentes/ | En bronze/ | En chunks |
|---|---|---|---|
| `@` | 8 | 0 | 0 |
| `12345678Z` | 1 | 0 | 0 |
| `23456789D` | 1 | 0 | 0 |
| `34567890V` | 1 | 0 | 0 |

La columna `fuentes/` demuestra que la búsqueda encuentra los datos cuando están.

### 2. Duplicados

- Ignorado por huella: `drive-politica-cancelacion-copia`, igual que `wiki-politica-cancelacion`.
- Casi duplicados (k = 5, umbral 0,9): `wiki-politica-reservas` y `drive-politica-reservas-v2`, Jaccard **0,937**. Se cargan los dos.

### 3. Permisos

Pregunta: «¿Cuál es el salario de un monitor de sala?»

| Grupo | Densa (top-3) | Palabras clave (top-3) |
|---|---|---|
| `empleados` | tarifas › Cuotas, normas de sala › Aforo, atención al socio › Escalado | normas de sala › Acceso, reservas › Faltas, reservas › Lista de espera |
| `directivos` | bandas › Bandas por puesto, Bonus, Revisión | bandas › Bandas por puesto, Alcance, Bonus |

Con `empleados` las bandas salariales no aparecen en ninguna de las dos búsquedas.

### 4. Cambio de permisos

Tras `syncPermissions("drive-bandas-salariales", ["empleados"])`, con `empleados`:

| Densa (top-3) | Palabras clave (top-3) |
|---|---|
| **bandas › Bandas por puesto**, tarifas › Cuotas, **bandas › Bonus** | **bandas › Bandas por puesto**, normas de sala › Acceso, reservas › Faltas |

No se recalcula ningún embedding. El script restaura después los permisos, y repetir la ingesta genera 0 embeddings.

## Decisiones

- **Filtro dentro del SQL** (`allowed_groups && $2`), antes del `LIMIT`, en las dos búsquedas.
- **`::tsquery` en lugar de `to_tsquery`.** La consulta sugerida en el enunciado aplica el diccionario dos veces y no encontraba 15 de 381 palabras de las fuentes (por ejemplo, «correo», «bloqueo» o «mantenimiento»). Las palabras se siguen uniendo con OR.
- **Actualización quirúrgica:** se comparan los chunks esperados con los guardados. Los embeddings se piden antes de abrir la transacción, y documentos y chunks cambian juntos.
- **Si una fuente falla, se aborta toda la ingesta:** con una copia restringida sin leer, su duplicado abierto quedaría visible.
- **`fuentes.json` manda:** la siguiente ingesta restaura sus permisos y borra lo que ya no está en él.

## Limitaciones

- `ts_rank` no da más peso a las palabras raras, y el diccionario reduce «sala» a `sal`. En la prueba 3, la sección «Nómina» (la única visible para empleados que habla de salario) queda la octava. La búsqueda densa y la de palabras se podrían combinar (RRF).
- La búsqueda densa siempre devuelve k resultados, aunque ninguno responda: no hay umbral de distancia.
- El enmascarado no cubre nombres de personas, teléfonos extranjeros ni NIE.
- Los casi duplicados aparecen dos veces en los resultados.
- Comparar todos los pares con Jaccard no escala a miles de documentos.
- Cambiar `MODELO_EMBEDDING` no regenera los embeddings: hay que vaciar la tabla `chunks`.
