# Laboratorio pgvector: RAG con TypeScript, OpenAI y PostgreSQL

Un RAG sobre un corpus inventado (el gimnasio **Fibra Norte**) que puede buscar en dos almacenes intercambiables: un array en memoria o PostgreSQL con la extensión **pgvector**.

## Requisitos

- Node.js 20 o superior
- Docker con Docker Compose
- Una clave de API del curso

## 1. Instalar dependencias

```bash
npm install
```

## 2. Configurar el entorno

Copia la plantilla y rellena tu clave:

```bash
cp .env.example .env
```

```env
OPENAI_API_KEY=<tu clave del curso>
OPENAI_BASE_URL=https://ai.commitacademy.io/v1
MODELO=fast
MODELO_EMBEDDING=embed
DATABASE_URL=postgresql://rag:rag@localhost:5433/rag
```

`.env` está en `.gitignore`: no se sube al repositorio.

> **Elegir almacén:** si `DATABASE_URL` está definida se usa pgvector; si la borras (o la dejas vacía) se usa el buscador en memoria, sin base de datos.

## 3. Arrancar la base de datos

```bash
docker compose up -d --wait
```

Levanta PostgreSQL 17 con pgvector en el puerto **5433** de tu máquina (usuario, contraseña y base: `rag`). El `--wait` espera a que esté lista.

Comprobar que funciona:

```bash
docker compose ps
```

Para pararla conservando los datos: `docker compose down`.
Para pararla **y borrar los datos**: `docker compose down -v`.

## 4. Indexar los documentos

```bash
npm run indexar
```

Crea la extensión, la tabla `chunks` y el índice HNSW (`esquema.sql`), calcula los embeddings de los 10 documentos de `src/corpus.ts` y los guarda con `INSERT ... ON CONFLICT (id) DO UPDATE`.

Es **idempotente**: puedes ejecutarlo todas las veces que quieras y seguirá habiendo 10 filas.

Ver lo que hay guardado:

```bash
docker compose exec db psql -U rag -d rag -c "SELECT id, metadatos->>'fecha' AS fecha, metadatos->>'titulo' AS titulo FROM chunks ORDER BY id;"
```

## 5. Hacer preguntas

```bash
npm run preguntar -- "¿Con cuánta antelación tengo que avisar para darme de baja?"
```

Muestra los fragmentos que ha recuperado (id, similitud, fecha y título) y la respuesta del modelo, que solo puede usar esos fragmentos.

Con filtro por fecha (solo pgvector). Excluye los documentos anteriores a esa fecha, por ejemplo la política de bajas de 2024:

```bash
npm run preguntar -- "¿Con cuánta antelación tengo que avisar para darme de baja?" --desde 2026-01-01
```

Otras preguntas para probar:

- `"¿Me devolvéis el dinero si me arrepiento a los pocos días de apuntarme?"` (el documento formal habla de "desistimiento" y "reintegro")
- `"¿A qué hora abrís los domingos?"`
- `"¿Hay escalada?"` (antes de la sección 6, no hay respuesta)

## 6. Demo: añadir un documento nuevo

```bash
npm run demo-extra
```

Pregunta por la escalada, indexa `src/documento-extra.ts` (la nueva sala de boulder) y repite las preguntas. Se ve cómo el sistema pasa de "no tengo esa información" a responder con datos exactos, sin cambiar nada del código.

> Deja la base con **11 filas**. Se puede repetir: borra el documento 11 al empezar. Para volver a 10 filas: `docker compose exec db psql -U rag -d rag -c "DELETE FROM chunks WHERE id = 11;"`

## 7. Comprobaciones

```bash
npm run comparar -- "¿Con cuánta antelación tengo que avisar para darme de baja?"
```

Muestra el ranking del buscador en memoria y el de pgvector, uno junto al otro, para comprobar que dan los mismos documentos en el mismo orden.

```bash
npm run diagnostico
```

Diagnóstico del retrieval con tres escenarios: pregunta con respuesta **directa** en el corpus, **implícita** (coloquial frente a vocabulario formal) y **sin respuesta**. Para cada una muestra los chunks recuperados con su similitud y un veredicto (el documento esperado aparece primero, o el sistema no inventa).

> Para que `comparar` sea justo, la base debe tener los mismos 10 documentos que el corpus (sin el documento extra).

## 8. Tests

```bash
npm test
```

Ningún test llama al modelo: `tests/setup.ts` sustituye los embeddings y el chat por versiones falsas.

- **39 tests** no necesitan base de datos (coseno, corpus, buscador en memoria, RAG, elección de almacén).
- **22 tests** usan un pgvector real, en una base aparte llamada `rag_test` que se crea sola en el mismo contenedor. **No tocan tu base `rag`.** Si Postgres no está accesible, se saltan.

## Estructura

```
compose.yaml           PostgreSQL 17 + pgvector
esquema.sql            extensión, tabla chunks e índice HNSW
src/
  tipos.ts             el contrato: Resultado y Search
  corpus.ts            10 documentos inventados
  documento-extra.ts   documento que NO está en el corpus
  openai.ts            cliente y función embeber()
  memoria.ts           buscador en memoria (coseno a mano)
  pgvector.ts          buscador en pgvector (+ filtro por fecha)
  search.ts            createSearch(): elige el almacén
  rag.ts               answerQuestion(): el RAG
  indexar.ts           guarda los documentos sin duplicar
  preguntar.ts         comando para hacer preguntas
  comparar.ts          ranking de memoria y pgvector, lado a lado
  diagnostico.ts       diagnóstico con tres escenarios de prueba
  demo-extra.ts        demo del documento nuevo
tests/                 tests con Vitest
evidencias/            capturas de las comprobaciones
```

## Cómo encajan las piezas

```
pregunta ──► answerQuestion(search, pregunta, k)
                  │
                  ▼
             search()  ◄── createSearch() elige uno:
                  │         ├─ createPgSearch      (pgvector)
                  │         └─ createMemorySearch  (array en memoria)
                  ▼
        k chunks { id, titulo, fuente, fecha, texto, similitud }
                  │
                  ▼
        prompt "responde solo con este contexto" ──► modelo ──► respuesta
```

`answerQuestion` solo conoce el tipo `Search`; no sabe en qué almacén busca. La similitud es coseno (de −1 a 1, más es mejor) en los dos almacenes. En pgvector se obtiene como `1 - distancia` con el operador `<=>`.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `ECONNREFUSED` al indexar o preguntar | La base no está arrancada: `docker compose up -d --wait` |
| `port is already allocated` | El puerto 5433 está ocupado: cambia el de la izquierda en `compose.yaml` y en `DATABASE_URL` |
| `expected 1024 dimensions` o error de dimensión | La columna no coincide con tu modelo de embeddings. Mide la longitud del vector antes de cambiar `vector(1024)` en `esquema.sql` |
| Los embeddings no sirven | Comprueba que `embeber` pide `encoding_format: "float"` (ya está en `src/openai.ts`) |
| La respuesta usa datos antiguos de las bajas | La búsqueda por similitud no sabe qué versión es la vigente. Usa `--desde 2026-01-01` |
