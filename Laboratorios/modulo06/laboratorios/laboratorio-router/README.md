# Laboratorio router: ¿qué estrategia de RAG para cada pregunta?

Un router decide, para cada pregunta, qué estrategia de RAG aplicar sobre el corpus de la tienda de bicicletas Ciclos Brisa (26 documentos: fichas de producto y políticas), y la evaluación mide si acierta y cuánto cuesta cada camino. Las ejecuciones quedan trazadas en Langfuse.

Reutiliza sin cambios el código del laboratorio *Diagnostica y mejora tu retrieval* (`corpus`, `denseSearch`, `keywordSearch`, `rrf`, `hybridSearch`, `rewriteQuery` y las trazas). Lo nuevo es:

| Archivo | Qué hace |
|---|---|
| [src/estrategias.ts](./src/estrategias.ts) | `STRATEGIES`: la configuración de las seis rutas en un solo sitio. |
| [src/router.ts](./src/router.ts) | `classifyQuery`: modelo `fast` con salida estructurada → `{ strategy, reason }`. Ruta de reserva `factual` si la salida no se puede leer. |
| [src/rerank.ts](./src/rerank.ts) | `rerank(pregunta, candidatos, topN)`: el modelo del curso puntúa de 0 a 10 cada candidato. |
| [src/respuestas.ts](./src/respuestas.ts) | Respuestas de las rutas sin búsqueda (directa y rechazo). |
| [src/pipeline.ts](./src/pipeline.ts) | `answerQuestion`: clasifica, ejecuta la ruta y responde, con los tokens de cada paso por separado. |
| [src/metricas.ts](./src/metricas.ts) · [src/evaluar-router.ts](./src/evaluar-router.ts) | Acierto, matriz de confusión y costes; el script de evaluación. |
| [preguntas_router.json](./preguntas_router.json) | 15 preguntas con su ruta esperada (3 son casos frontera). |

## Las rutas

| Ruta | Qué hace |
|---|---|
| `factual` | Búsqueda densa → top-3 |
| `lookup` | Búsqueda híbrida (densa + palabras clave + RRF) → top-3 |
| `comparative` | Densa top-20 → re-ranking → top-3 |
| `vague` | Reescritura → densa → top-3 |
| `conversational` | Respuesta directa, **sin búsqueda** |
| `out_of_domain` | Rechazo, **sin búsqueda** (texto fijo, 0 tokens) |

El pipeline no tiene `if` por nombre de ruta: lee la receta de `STRATEGIES[ruta]` (`search`, `rewrite`, `hybrid`, `rerank`, `candidatos`, `topN`). En `conversational` y `out_of_domain` no se llama a la base de datos ni a los embeddings; lo demuestran el campo `buscado: false` del resultado, la fase `sin-busqueda` de la traza y los tests.

## Puesta en marcha

Requisitos: Docker y Node.js. Los `.env` con secretos no están en el zip; se crean a partir de las plantillas.

1. **Langfuse** (opcional: sin él todo funciona, solo que sin trazas). Copia la plantilla y sustituye cada valor por uno aleatorio (`openssl rand -hex 16`, o `-hex 32` para `ENCRYPTION_KEY`):
   ```bash
   cp langfuse/.env.example langfuse/.env
   ```
2. **Laboratorio**: copia la plantilla y rellena la clave del curso. `LANGFUSE_PUBLIC_KEY` y `LANGFUSE_SECRET_KEY` deben ser los mismos valores que en `langfuse/.env`.
   ```bash
   cp .env.example .env
   ```

```bash
npm install
docker compose up -d --wait            # Postgres + pgvector en localhost:5434
npm run indexar                        # solo si la base de datos está vacía
(cd langfuse && docker compose up -d)  # Langfuse en http://localhost:3001
```

Si ya tienes el Postgres del laboratorio de retrieval encendido en el puerto 5434, no hace falta `docker compose up` ni `indexar`: este laboratorio usa la misma base de datos. Al terminar: `docker compose down` y `(cd langfuse && docker compose down)`.

## Cómo ejecutar el pipeline

```bash
npm run router -- "<pregunta>"
npm run router -- "¿Qué diferencias hay entre la BK-220 y la BK-225?"
```

Muestra la respuesta, la ruta y su razón, los chunks usados (o que no hubo búsqueda), los tokens de cada paso (clasificador, reescritura, búsqueda, re-ranking, generación y total), la latencia y el `session_id` para buscar la traza en Langfuse.

## Cómo ejecutar la evaluación

```bash
npm run evaluar
```

Pasa las 15 preguntas dos veces: con router y, para medir el coste de no usarlo, **de verdad** por la ruta `comparative` sin clasificador (30 ejecuciones, unos 3 minutos y unos 100.000 tokens). Escribe `resultados_router.md` con acierto, matriz de confusión, coste por ruta y el detalle por pregunta con la razón del clasificador. Los tests (`npm test`) no llaman al modelo. `npm run evaluar-retrieval` ejecuta la evaluación del laboratorio anterior.

## Qué cambié en el prompt del clasificador tras la primera evaluación

La primera versión del prompt describía las seis rutas con un ejemplo cada una y acertó **12 de 15 (80 %)** ([resultados_router_v1.md](./resultados_router_v1.md)). Fallaron justo los tres casos frontera, y la `reason` del clasificador mostró el motivo de cada uno: en la comparación entre la BK-220 y la BK-225 y en "oye, lo de la BK-225, ¿eso sigue sin haber o qué?" el modelo vio un código de producto y eligió `lookup` ignorando que la primera compara y la segunda es coloquial; y en "¿para qué sirve el cambio de marchas?" razonó que una pregunta general sobre bicicletas "no es de la tienda" y la mandó a `out_of_domain` en lugar de `conversational`. No era un problema del modelo sino del prompt, que no decía qué pesa más cuando varias rutas encajan. Añadí dos **reglas de prioridad**: (1) un código, un número o una fecha no bastan para `lookup`, manda la intención (si compara es `comparative`, si es coloquial es `vague`, y solo es `lookup` si la pregunta es clara y pide un dato concreto); (2) las bicicletas y el ciclismo sí pertenecen al dominio, así que una pregunta general sobre ellas es `conversational` y `out_of_domain` se reserva para lo que no tiene relación con la tienda ni con las bicicletas. Añadí además ejemplos nuevos que **no** son preguntas del archivo de prueba, para no medir memoria. Con esa segunda versión el acierto sube a **15 de 15** ([resultados_router_v2.md](./resultados_router_v2.md)), con una advertencia: escribí las reglas mirando esos tres fallos y las medí con las mismas 15 preguntas, así que el 100 % es optimista y habría que confirmarlo con preguntas nuevas.

## Resultados de la evaluación (segunda versión del prompt)

Detalle completo en [resultados_router.md](./resultados_router.md).

**Acierto del router: 15/15 (100 %)** (primera versión: 12/15, 80 %).

**Matriz de confusión** (filas: ruta esperada; columnas: ruta elegida; `·` = 0):

| esperada \ elegida | factual | lookup | comparative | vague | conversational | out_of_domain |
|---|---|---|---|---|---|---|
| **factual** | 3 | · | · | · | · | · |
| **lookup** | · | 3 | · | · | · | · |
| **comparative** | · | · | 2 | · | · | · |
| **vague** | · | · | · | 3 | · | · |
| **conversational** | · | · | · | · | 2 | · |
| **out_of_domain** | · | · | · | · | · | 2 |

**Coste por ruta** (los tokens medios incluyen el clasificador; el re-ranking va aparte):

| Ruta | Preguntas | Tokens medios | de ellos, re-ranking | Latencia media (ms) |
|---|---|---|---|---|
| factual | 3 | 1.769 | 0 | 2.087 |
| lookup | 3 | 1.779 | 0 | 2.248 |
| comparative | 2 | 5.530 | 3.610 | 4.034 |
| vague | 3 | 2.101 | 0 | 3.395 |
| conversational | 2 | 1.326 | 0 | 1.879 |
| out_of_domain | 2 | 1.076 | 0 | 920 |

**Coste de no usar router** (las 15 preguntas por `comparative`, medido ejecutándolas):

| | Tokens totales | de ellos, re-ranking | Latencia total (s) |
|---|---|---|---|
| Con router | 32.808 | 7.220 | 36,9 |
| Sin router | 65.270 | 54.522 | 39,6 |

El router ahorra un **49,7 % de los tokens** y solo un 6,8 % de latencia: el ahorro está en el re-ranking (84 % de los tokens sin router), no en la espera, porque el clasificador añade una llamada a cada pregunta. Con la primera versión del prompt el ahorro era del 63,2 %, pero parte de él venía de preguntas que iban por una ruta barata equivocada; el prompt más largo también encarece cada clasificación (de unos 770 a unos 1.090 tokens).

## Límites

- Con 15 preguntas, una sola pregunta mal clasificada mueve el acierto 6,7 puntos.
- El acierto mide si se eligió la ruta esperada, no si la respuesta final es buena.
- El re-ranking con el modelo del curso es un juez muy tajante: en una prueba puntuó con 0 a 18 de 20 candidatos.
