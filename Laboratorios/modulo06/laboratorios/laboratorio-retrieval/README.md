# Laboratorio de retrieval: Ciclos Brisa

RAG sobre un corpus inventado de 26 documentos (fichas de producto y políticas de una tienda de bicicletas) con cuatro modos de búsqueda: `dense`, `rewrite`, `multiquery` e `hybrid`. Las ejecuciones quedan trazadas en Langfuse.

## Puesta en marcha

Requisitos: Docker y Node.js. Los `.env` con secretos no están en el repositorio; se crean a partir de las plantillas:

1. **Langfuse** (`langfuse/.env`). Copia la plantilla y sustituye cada `<generar: ...>` por el valor que indica (`openssl rand -hex 16`, o `-hex 32` para `ENCRYPTION_KEY`). Elige también la contraseña del usuario.
   ```bash
   cp langfuse/.env.example langfuse/.env
   ```
2. **Laboratorio** (`.env`). Copia la plantilla y rellena la clave del curso. `LANGFUSE_PUBLIC_KEY` y `LANGFUSE_SECRET_KEY` deben ser **los mismos valores** que pusiste en `langfuse/.env`, porque Langfuse crea el proyecto con esas claves. Sin ellas todo funciona, solo que sin trazas.
   ```bash
   cp .env.example .env
   ```

```bash
npm install
docker compose up -d --wait            # Postgres + pgvector en localhost:5434
(cd langfuse && docker compose up -d)  # Langfuse v3 en http://localhost:3001
```

Para ver las trazas, entra en http://localhost:3001 con el `LANGFUSE_USER_EMAIL` y la `LANGFUSE_USER_PASSWORD` de `langfuse/.env` (proyecto `laboratorio-retrieval`). Al terminar, apaga todo con `docker compose down` y `(cd langfuse && docker compose down)`.

## Cómo indexar

```bash
npm run indexar
```

Crea el esquema ([esquema.sql](./esquema.sql): tabla `chunks`, índice HNSW y columna generada `tsv` con índice GIN) y guarda los 26 documentos de [src/corpus.ts](./src/corpus.ts) con su embedding. Es idempotente: ejecutarlo dos veces no duplica filas.

## Cómo ejecutar el pipeline

```bash
npm run preguntar -- "<pregunta>" [dense|rewrite|multiquery|hybrid]
npm run preguntar -- "precio y stock de la BK-225" hybrid
```

Sin modo, usa `hybrid`. Muestra la respuesta, el top-3 recuperado, los tokens, la latencia y el `session_id` con el que buscar la traza en Langfuse.

| Modo | Qué hace |
|---|---|
| `dense` | Búsqueda en pgvector. |
| `rewrite` | Búsqueda densa; un juez (salida estructurada) decide si reescribir la pregunta y, solo entonces, busca de nuevo con la reescrita. |
| `multiquery` | Genera 3 variantes, busca con la original y con cada una, y fusiona con RRF. |
| `hybrid` | Búsqueda densa y por palabras clave (`tsvector`), fusionadas con RRF. |

En todos los modos el contexto de la respuesta es el top-3.

## Cómo ejecutar la evaluación

```bash
npm run evaluar
```

Pasa las 10 preguntas de [preguntas.json](./preguntas.json) por los 4 modos (40 ejecuciones, unos minutos), escribe [resultados.md](./resultados.md) con el detalle por pregunta y modo, y imprime el resumen. Todas las trazas de una evaluación comparten sesión en Langfuse. Los tests se lanzan con `npm test`.

## Resultados de la evaluación

Criterio del laboratorio: acierta si algún documento esperado está en el top-3. Detalle por pregunta en [resultados.md](./resultados.md).

| Modo | Aciertos | Tokens medios | Latencia media (ms) |
|---|---|---|---|
| dense | 10/10 | 744 | 1397 |
| rewrite | 10/10 | 1701 | 3044 |
| multiquery | 10/10 | 1271 | 2967 |
| hybrid | 8/10 | 738 | 1368 |

## Diagnóstico de los fallos en modo `dense`

Con el criterio del laboratorio **ninguna pregunta falla en `dense`** (10/10), así que no hay fallos de ese tipo que diagnosticar. Pero ese criterio es generoso con las preguntas cuya respuesta está repartida: basta con un documento esperado para acertar. Por eso apliqué también un criterio estricto, **cobertura completa** (todos los documentos esperados en el top-3), y leí las respuestas generadas. Con él fallan dos preguntas, las dos de respuesta repartida.

Los cuatro pilares: (1) el dato existe en el índice, (2) la pregunta está bien formulada, (3) el chunk recuperado sirve, (4) la respuesta es adecuada.

### Pregunta 7: EB-500 con el cuadro roto (esperados 15, 16, 17; top-3 denso: 17, 15, 13)

| Pilar | ¿Falla? | Evidencia |
|---|---|---|
| 1. El dato existe | No | Los tres documentos están indexados. |
| 2. Pregunta bien formulada | No | Es larga y precisa: pide plazo, qué se puede exigir y cuánto devuelven. |
| 3. Chunk recuperado | **Sí** | Falta el documento 16 (defecto de origen). Está en el puesto 4 (score 0,363) y el 13, sobre garantía, se cuela en el 3 (0,386). La diferencia es mínima. |
| 4. Respuesta | **Sí, en parte** | Dice que se puede pedir "un reembolso completo". No menciona que primero se elige entre reparación o sustitución y que el reembolso íntegro solo llega si ninguna es posible en 30 días. Sin el documento 16, el modelo no tiene esa regla. |

**Qué lo arregla:** `multiquery` (top-3: 17, 15, 16). Una variante con vocabulario de política ("defecto de origen", "reparación o sustitución") acerca el documento 16. `rewrite` no lo arregla porque el juez da por buena la pregunta y no reescribe. `hybrid` empeora (4, 13, 19): ni siquiera acierta con el criterio del laboratorio.

### Pregunta 8: devolver una bici pagada a plazos (esperados 11, 17, 24; top-3 denso: 17, 24, 23)

| Pilar | ¿Falla? | Evidencia |
|---|---|---|
| 1. El dato existe | No | Los tres documentos están indexados. |
| 2. Pregunta bien formulada | Parcial | Usa "plazo legal" y "a plazos", pero no nombra el desistimiento. El documento 11 está en el puesto 7 (0,374). |
| 3. Chunk recuperado | **Sí** | Falta el documento 11 (política de desistimiento). El 23, sobre recogida en tienda, ocupa su puesto (0,408). |
| 4. Respuesta | **Sí, en parte** | Responde bien la financiación y el plazo de reembolso, pero no dice cuánto dura el plazo de desistimiento ni qué condiciones tiene la devolución, que era la parte de la pregunta sobre "dentro del plazo legal". |

**Qué lo arregla:** `rewrite` (top-3: 11, 24, 17). El juez detecta que la pregunta es coloquial y la reescritura con vocabulario formal ("desistimiento", "reembolso", "financiación") recupera el documento 11. `multiquery` no lo arregla (17, 24, 23) y `hybrid` tampoco (17, 24, 19).

### Otras observaciones

- **Pregunta 2** (caja abollada): recupera el documento correcto, pero la respuesta cita mal los fragmentos. Atribuye al [2] (documento 16) una regla que sale del [1] (documento 15). Es un problema de generación y no de recuperación; ningún modo lo toca.
- **Códigos casi idénticos** (preguntas 4 a 6): `dense` distingue bien BK-225 de BK-220 y SKU-LUZ301 de SKU-LUZ310 en este corpus. Se cuela algún documento de ruido en el top-3 (el 3 en la pregunta 5, el 2 en la 6), pero el correcto va primero.
- **`hybrid` falla en las preguntas 3 y 7** (criterio del laboratorio). La consulta OR de palabras clave añade ruido con preguntas coloquiales o largas y RRF lo sube al top-3.

### Conclusión

Ningún modo es mejor en todo. Con cobertura completa, `dense` acierta 8 de 10 preguntas. `multiquery` arregla la 7 y `rewrite` arregla la 8, pero cada uno cuesta entre 1,7 y 2,3 veces los tokens de `dense` y algo más del doble de latencia. Con un corpus tan pequeño, `dense` ya basta para la mayoría de las preguntas; los modos caros solo compensan cuando la respuesta está repartida en varios documentos.

## Evidencias

Capturas en [evidencias/](./evidencias). Ninguna muestra claves; las de terminal (07 a 09) son renders de la salida real de los comandos.

| Captura | Qué demuestra |
|---|---|
| `evidencia_01_langfuse_sesiones` | Sesiones en Langfuse: evaluación (40 trazas), diagnóstico y ejecuciones sueltas. |
| `evidencia_02_langfuse_sesion_evaluacion` | Sesión de la evaluación con una traza por pregunta y modo. |
| `evidencia_03_traza_dense_p7` | Traza de `dense`: documentos indexados, búsqueda, embedding y generación. |
| `evidencia_04_traza_multiquery_p7` | Traza de `multiquery`: expansión en variantes, 4 búsquedas y fusión RRF. |
| `evidencia_05_traza_rewrite_p8` | Traza de `rewrite`: el juez dice `rewrite: true`, se reescribe y se busca de nuevo. |
| `evidencia_06_traza_hybrid_p7` | Traza de `hybrid`: búsqueda densa, palabras clave y fusión. |
| `evidencia_07_indice_postgres` | Los 26 documentos indexados y la tabla `chunks` con `tsv` e índices HNSW y GIN. |
| `evidencia_08_tests` | Los 17 tests pasan. |
| `evidencia_09_resultados_evaluacion` | Resumen por modo de la evaluación. |
