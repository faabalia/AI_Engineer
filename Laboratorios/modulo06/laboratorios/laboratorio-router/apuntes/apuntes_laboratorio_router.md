# Apuntes: laboratorio router para RAG

Estos apuntes explican qué hace el proyecto, cómo está organizado y cómo se construiría desde cero, paso a paso. El enunciado pide construir un router que decida, para cada pregunta, qué estrategia de RAG aplicar, y medir si acierta y cuánto cuesta cada camino.

---

## 1. Idea general

Un RAG (Retrieval-Augmented Generation) típico hace siempre lo mismo: busca documentos relevantes y se los da a un modelo para que responda. Eso es caro e innecesario para algunas preguntas:

- Un saludo no necesita documentos.
- Una pregunta sobre Japón no tiene nada que ver con la tienda.
- Una comparación entre dos productos necesita más candidatos y reordenarlos.
- Un código de producto se busca mejor con palabras clave que con similitud semántica.

El **router** es un clasificador barato que mira la pregunta y elige una de seis **rutas**. Cada ruta es una receta distinta:

| Ruta | Cuándo | Qué hace |
|---|---|---|
| `factual` | Respuesta en un documento, pregunta clara | Búsqueda densa → top-3 |
| `lookup` | Código, número de pedido o fecha concreta | Búsqueda híbrida (densa + palabras clave + RRF) → top-3 |
| `comparative` | Compara opciones o pide precisión | Densa top-20 → re-ranking → top-3 |
| `vague` | Ambigua o coloquial | Reescritura → densa → top-3 |
| `conversational` | Saludo o pregunta general sobre bicicletas | Respuesta directa, **sin búsqueda** |
| `out_of_domain` | Nada que ver con la tienda | Rechazo fijo, **sin búsqueda** |

El dominio es una tienda ficticia, **Ciclos Brisa**, con 26 documentos (fichas de producto y políticas). Es ficticia a propósito: el modelo no conoce esos datos, así que cualquier dato correcto tiene que venir del corpus.

### Qué se evalúa

1. **Acierto**: porcentaje de preguntas cuya ruta elegida coincide con la esperada.
2. **Matriz de confusión**: ruta esperada frente a ruta elegida.
3. **Coste por ruta**: tokens y latencia medios, con el re-ranking contado aparte.
4. **Coste de no usar router**: las mismas preguntas ejecutadas siempre por `comparative`, la ruta más cara.

---

## 2. Mapa del proyecto

```
laboratorio-router/
├── src/
│   ├── estrategias.ts     ← NUEVO. Tabla STRATEGIES: la receta de cada ruta
│   ├── router.ts          ← NUEVO. SYSTEM_PROMPT y classifyQuery
│   ├── rerank.ts          ← NUEVO. rerank(): el modelo puntúa de 0 a 10
│   ├── respuestas.ts      ← NUEVO. Respuesta directa y rechazo (sin búsqueda)
│   ├── pipeline.ts        ← NUEVO. answerQuestion: clasifica, ejecuta, responde
│   ├── metricas.ts        ← NUEVO. Acierto, matriz, costes (funciones puras)
│   ├── evaluar-router.ts  ← NUEVO. Script de evaluación
│   ├── preguntar-router.ts← NUEVO. CLI: npm run router -- "<pregunta>"
│   ├── busqueda.ts        (reutilizado) denseSearch, keywordSearch, hybridSearch
│   ├── rrf.ts             (reutilizado) Reciprocal Rank Fusion
│   ├── llm.ts             (reutilizado) rewriteQuery, generarRespuesta...
│   ├── openai.ts          (reutilizado) cliente, completar, embeber
│   ├── traza.ts           (reutilizado) trazas en Langfuse
│   ├── db.ts              (reutilizado) pool de Postgres
│   ├── corpus.ts          (reutilizado) los 26 documentos
│   ├── indexar.ts         (reutilizado) carga el corpus en Postgres
│   ├── tipos.ts           (reutilizado) interfaz Hit
│   └── rag.ts, preguntar.ts, evaluar.ts   (del laboratorio anterior, no se tocan)
├── tests/                 Pruebas con Vitest; ninguna llama al modelo
├── apuntes/               Documentación (esta carpeta)
├── evidencias/            Capturas de Langfuse y de tests
├── langfuse/              docker-compose de Langfuse y su plantilla .env
├── compose.yaml           Postgres + pgvector (puerto 5434)
├── esquema.sql            Tabla chunks + índices HNSW y GIN
├── preguntas_router.json  15 preguntas con ruta esperada
├── resultados_router*.md  Informes de evaluación (v1, v2 y final)
├── package.json
└── .env / .env.example
```

Los archivos marcados como **reutilizados** vienen del laboratorio *Diagnostica y mejora tu retrieval* y el enunciado pide no cambiarlos. Eso se cumple: el router se apoya en ellos a través de sus funciones.

---

## 3. Piezas clave

### 3.1 Tabla de rutas: `estrategias.ts`

Toda la configuración de las rutas está en un solo objeto. El pipeline **no contiene ningún `if` por nombre de ruta**: lee la receta.

```ts
export interface Estrategia {
  search: boolean;      // ¿consulta la base de datos?
  rewrite: boolean;     // ¿reescribe la pregunta antes de buscar?
  hybrid: boolean;      // true = densa + palabras clave + RRF; false = solo densa
  rerank: boolean;      // ¿reordena con el juez de relevancia?
  candidatos: number;   // cuántos candidatos recupera la búsqueda
  topN: number;         // cuántos chunks ve el modelo al generar
  respuesta: "documentos" | "directa" | "rechazo";
}
```

Un detalle importante: `comparative` pide **20 candidatos** y solo después corta a 3. Si se cortara antes, el re-ranking no podría subir nada.

La tabla también define `RUTA_RESERVA = "factual"` (si el clasificador falla) y `RUTA_MAS_CARA = "comparative"` (contra la que se mide el ahorro).

### 3.2 El clasificador: `router.ts`

`classifyQuery(pregunta)` llama al modelo `fast` con **salida estructurada** (un JSON Schema con `strategy` restringido al `enum` de rutas y `reason`). Solo decide: no responde al usuario.

```ts
const decision = parsearDecision(contenido);
if (decision) return decision;
// Si no se puede leer o la ruta no existe:
await fase.fase("clasificador-fallback", { contenido, rutaReserva: RUTA_RESERVA }, async () => motivo);
return { strategy: RUTA_RESERVA, reason: motivo, fallback: true };
```

Puntos a entender:

- `parsearDecision` devuelve `null` en vez de lanzar error. Así el que llama decide qué hacer.
- El fallo queda registrado en la traza como fase `clasificador-fallback`.
- `SYSTEM_PROMPT` describe la tienda y las seis rutas, con un ejemplo por ruta. **Los ejemplos no son preguntas del archivo de prueba**, porque si lo fueran la evaluación mediría memoria y no generalización.

### 3.3 El re-ranking: `rerank.ts`

`rerank(pregunta, candidatos, topN)` manda la pregunta y los candidatos numerados al modelo del curso. El modelo devuelve con salida estructurada una puntuación de 0 a 10 por candidato. Después:

- `ordenarPorPuntuacion` ordena de mayor a menor y corta a `topN`.
- El juez puede equivocarse, así que se protege de índices fuera de rango, repetidos, candidatos sin puntuar (valen 0) y puntuaciones fuera de rango (se recortan).
- Si la respuesta del juez es ilegible, se conserva el orden de la búsqueda y se registra `reranking-fallback`.
- Los empates se resuelven por el orden original, porque `sort` es estable.

El enunciado permite usar `qwen3-reranker-8b` de Fireworks en lugar del modelo del curso. Aquí se usa el modelo del curso.

### 3.4 Sin búsqueda: `respuestas.ts`

- `respuestaDirecta`: llamada al modelo sin contexto de documentos. Las instrucciones le piden no inventar datos de la tienda.
- `respuestaRechazo`: texto fijo, **0 tokens**. No hace falta un modelo para decir siempre lo mismo.

### 3.5 El pipeline: `pipeline.ts`

`answerQuestion(pregunta, opciones)` sigue estos pasos:

1. **Clasificar**. Siempre se hace. Con `forzarRuta` se salta el clasificador; solo sirve para medir el coste de no usar router.
2. **Leer la receta**: `const receta = STRATEGIES[ruta]`.
3. Si `receta.search` es `false`, se registra la fase `sin-busqueda` con `{ baseDeDatos: false, embeddings: false }` y se responde sin tocar la base de datos.
4. Si busca:
   - Se comprueba que hay documentos indexados.
   - Si `receta.rewrite`, se reescribe la consulta. **La generación usa la pregunta original**, no la reescrita.
   - Se busca `receta.candidatos` resultados, con `hybridSearch` o `denseSearch`.
   - Si `receta.rerank`, se reordena.
   - Se corta a `topN` y se genera la respuesta.
5. Devuelve `RespuestaRouter` con respuesta, ruta, razón, `fallback`, ids usados, `buscado`, tokens por paso, latencia, `sessionId` y `traceId`.

La función `medir` calcula los tokens de cada paso como diferencia de un contador compartido. Así cada paso se cuenta por separado sin duplicar nada.

### 3.6 Métricas: `metricas.ts`

Son funciones puras, sin llamadas a modelos ni a la base de datos:

- `acierto(filas)`: aciertos, total y porcentaje. Un error cuenta como fallo.
- `matrizConfusion(filas)`: `matriz[esperada][elegida]`, con columna `error` aparte.
- `costePorRuta(filas)`: agrupa por la ruta **ejecutada** (la elegida), no por la esperada, porque es la que gasta tokens.
- `totales(filas)` y `ahorro(conRouter, sinRouter)`: el ahorro es negativo si cuesta más.

Por ser puras se pueden probar sin mocks. Están en `tests/metricas.test.ts`.

### 3.7 Evaluación: `evaluar-router.ts`

1. Ejecuta las 15 preguntas con router.
2. Ejecuta las mismas 15 con `forzarRuta: "comparative"`, es decir, de verdad y sin clasificador (30 ejecuciones en total).
3. Calcula acierto, matriz, coste y ahorro con `metricas.ts`.
4. Escribe `resultados_router.md` con todas las tablas y el detalle por pregunta, incluida la `reason` del clasificador.
5. Vacía las trazas a Langfuse. Todas las ejecuciones comparten un `sessionId` de evaluación.

### 3.8 Las trazas: `traza.ts`

Una **traza** de Langfuse por ejecución y una **fase** por paso. `Fase.fase(nombre, input, fn, opciones)` registra:

- `generation` si se pasa `modelo` (una llamada al modelo, con tokens).
- `span` en otro caso (búsqueda, RRF, sin-busqueda, etc.).

Si no hay claves de Langfuse, todo funciona igual, sin enviar nada. Esto permite ejecutar los tests y el pipeline sin Langfuse.

---

## 4. Base de datos y corpus

### 4.1 `compose.yaml` y `esquema.sql`

`compose.yaml` levanta **Postgres 17 con pgvector** en el puerto **5434**. El 5434 se eligió para no chocar con el Postgres del laboratorio de pgvector (5433).

`esquema.sql` crea una sola tabla:

```sql
CREATE TABLE IF NOT EXISTS chunks (
  id         integer PRIMARY KEY,
  titulo     text NOT NULL,
  fecha      text NOT NULL,
  texto      text NOT NULL,
  embedding  vector(1024) NOT NULL,
  tsv        tsvector GENERATED ALWAYS AS (to_tsvector('spanish', titulo || ' ' || texto)) STORED
);
```

- `embedding vector(1024)`: 1024 es la dimensión que devuelve el modelo `embed`.
- `tsv`: columna generada para búsqueda por palabras clave. Postgres la recalcula sola.
- Dos índices: **HNSW** sobre `embedding` (distancia coseno) y **GIN** sobre `tsv`.

### 4.2 `corpus.ts` e `indexar.ts`

`corpus.ts` contiene 26 documentos (`id`, `titulo`, `fecha`, `texto`). Tiene casos buscados a propósito:

- Códigos casi idénticos: BK-220 / BK-225, SKU-LUZ310 / SKU-LUZ301, CS-45 / CS-54. Solo el código los distingue.
- Políticas con vocabulario formal (desistimiento, conformidad, reembolso) que la gente pregunta de forma coloquial.
- Un tema repartido en varios documentos: "el producto llega roto" toca los documentos 14 a 18.

`indexar.ts` ejecuta `esquema.sql`, calcula los embeddings de los documentos y hace **upsert** (`ON CONFLICT (id) DO UPDATE`). Así ejecutarlo dos veces no duplica filas. Comprueba que cada vector tenga 1024 dimensiones antes de insertar.

### 4.3 Búsquedas: `busqueda.ts` y `rrf.ts`

- `denseSearch`: embedding de la pregunta y `ORDER BY embedding <=> $1` (distancia coseno). El score es `1 - distancia`.
- `keywordSearch`: `to_tsquery` con `|` en lugar de `&`. `plainto_tsquery` une las palabras con AND y una pregunta larga casi nunca encuentra nada.
- `hybridSearch`: densa y palabras clave en paralelo, fusionadas con RRF.
- `rrf`: Reciprocal Rank Fusion con `Σ 1 / (60 + posición)`. Fusiona por **posición**, no por score, porque los scores de cada buscador (coseno, `ts_rank`) no están en la misma escala.

---

## 5. Cómo se construiría paso a paso

Esta es la secuencia para reconstruir el laboratorio desde cero, en el orden en que tiene sentido hacerlo.

### Paso 0. Preparar la carpeta y el código base

1. Crear `laboratorio-router` y copiar el código del laboratorio anterior: `corpus`, `busqueda`, `rrf`, `llm`, `openai`, `traza`, `db`, `indexar`, `tipos`, `esquema.sql` y `compose.yaml`.
2. Copiar el `.env` del laboratorio anterior. Así se usa el mismo Postgres.
3. Crear `package.json` con `"type": "module"` y los scripts (`indexar`, `router`, `evaluar`, `test`).
4. Instalar dependencias:

   ```bash
   npm install dotenv langfuse openai pg
   npm install -D @types/pg tsx vitest
   ```

   Se usa `tsx` para ejecutar TypeScript y `vitest` para los tests. No hay `tsconfig.json`: `tsx` y `vitest` no lo necesitan para este proyecto.

5. Añadir `.gitignore` con `node_modules/`, `.env` y `.env.*` (excepto `.env.example`). Así no se suben los secretos.

### Paso 1. Infraestructura

1. Levantar Postgres con pgvector:

   ```bash
   docker compose up -d --wait
   ```

2. Cargar el corpus. Solo hace falta si la base de datos está vacía:

   ```bash
   npm run indexar
   ```

3. Opcional: levantar Langfuse (en `langfuse/`) para ver las trazas en http://localhost:3001.

Antes de seguir, comprobar que la base de datos tiene 26 filas. Si no, no tiene sentido construir nada más.

### Paso 2. Cliente de modelos y embeddings

Revisar `openai.ts`. Puntos importantes:

- `MODELO = "fast"` para el chat y `MODELO_EMBEDDING = "embed"` para los embeddings.
- `encoding_format: "float"` es **obligatorio**. Con el formato por defecto, el servicio del curso devuelve vectores que no sirven.
- `completar(nombre, mensajes, fase, esquema?)` envuelve la llamada en una fase y, si se pasa `esquema`, pide salida JSON con `response_format: json_schema`.

### Paso 3. Trazas

Revisar `traza.ts`: `Fase` (span o generation, con tokens acumulados) y `abrirTraza`. Las trazas se envían en segundo plano, así que `volcarTrazas()` debe llamarse antes de salir.

### Paso 4. La tabla de rutas

Crear `src/estrategias.ts`:

1. Definir `RUTAS` como `as const` y el tipo `Ruta` a partir de él.
2. Definir `esRuta` para validar la salida del modelo.
3. Definir la interfaz `Estrategia` y el objeto `STRATEGIES` con las seis rutas.
4. Definir `RUTA_RESERVA = "factual"` y `RUTA_MAS_CARA = "comparative"`.

Los valores que hay que decidir aquí son `candidatos` y `topN`. Las rutas con re-ranking necesitan más candidatos que `topN`.

### Paso 5. El clasificador

Crear `src/router.ts`:

1. Escribir `SYSTEM_PROMPT`: describir la tienda, las seis rutas con un ejemplo cada una, y las reglas de prioridad (ver sección 6).
2. Definir `ESQUEMA` para salida estructurada: `strategy` con `enum: RUTAS` y `reason`, con `additionalProperties: false`.
3. Escribir `parsearDecision(contenido)`: devuelve `Decision | null`.
4. Escribir `classifyQuery(pregunta, fase)`: llama a `completar` con el prompt y el esquema. Si `parsearDecision` devuelve `null`, registra `clasificador-fallback` y devuelve la ruta de reserva con `fallback: true`.

Probar primero con una sola pregunta:

```bash
npx tsx -e 'import("./src/router.ts").then(async m => console.log(await m.classifyQuery("¿Cuánto cuesta la revisión anual?")))'
```

### Paso 6. El re-ranking

Crear `src/rerank.ts`:

1. Escribir `SYSTEM_PROMPT_RERANK` (escala 0 a 10 y "puntúa TODOS los fragmentos").
2. Escribir `ESQUEMA_RERANK`: un array `puntuaciones` de objetos `{indice, puntuacion}`.
3. Escribir `parsearPuntuaciones` (devuelve `null` si el formato no es válido).
4. Escribir `ordenarPorPuntuacion(candidatos, puntuaciones, topN)`: protege contra índices inválidos, repetidos y puntuaciones fuera de rango.
5. Escribir `rerank(pregunta, candidatos, topN, fase)`: una sola llamada al juez con todos los candidatos numerados. Si no se puede leer, conserva el orden de la búsqueda y lo registra.

### Paso 7. Respuestas sin búsqueda

Crear `src/respuestas.ts`:

1. `respuestaDirecta`: llamada al modelo con instrucciones de no inventar datos de la tienda.
2. `respuestaRechazo`: texto fijo registrado como fase, sin llamada al modelo.

### Paso 8. El pipeline

Crear `src/pipeline.ts`, con `answerQuestion`:

1. Abrir la traza y crear el `TokensPorPaso`.
2. Clasificar con `medir` (con `forzarRuta` como alternativa para el experimento).
3. Leer `STRATEGIES[ruta]`. **No escribir ningún `if (ruta === ...)`**.
4. Rama sin búsqueda: fase `sin-busqueda` y respuesta directa o rechazo.
5. Rama con búsqueda: comprobar documentos indexados, reescribir si toca, buscar `candidatos`, reordenar si toca, cortar a `topN` y generar con la **pregunta original**.
6. Cerrar la traza tanto en éxito como en error.

Probar con una pregunta de cada ruta antes de seguir. Para cada una hay que comprobar:

- `buscado` es `false` en `conversational` y `out_of_domain`.
- La traza no tiene fases de base de datos en esas rutas.
- En `comparative`, aparece la fase `reranking`.

Para probarlo:

```bash
npm run router -- "¿Cuánto cuesta la revisión anual?"
npm run router -- "Hola, buenas tardes"
npm run router -- "¿Quién ganó el último Mundial de fútbol?"
```

### Paso 9. La CLI

Crear `src/preguntar-router.ts`: lee la pregunta de `process.argv`, llama a `answerQuestion` y muestra respuesta, ruta, razón, chunks usados, tokens por paso y `session_id`. Vacía las trazas y cierra el pool en `finally`.

Añadir el script en `package.json`:

```json
"router": "tsx src/preguntar-router.ts"
```

### Paso 10. Las preguntas de prueba

Crear `preguntas_router.json` con **15 preguntas**: al menos 2 por ruta y 2 o 3 casos frontera. Cada una tiene:

```json
{ "id": 7, "pregunta": "...", "ruta_esperada": "comparative", "docs_esperados": [1, 2], "frontera": true }
```

Los casos frontera del proyecto son:

- **P7**: "¿Qué diferencias hay entre la BK-220 y la BK-225...?" (compara, pero lleva códigos).
- **P11**: "oye, lo de la BK-225, ¿eso sigue sin haber o qué?" (coloquial, pero lleva código).
- **P13**: "¿Para qué sirve el cambio de marchas de una bicicleta?" (general sobre bicicletas, no es `out_of_domain`).

### Paso 11. Métricas puras

Crear `src/metricas.ts` con `acierto`, `matrizConfusion`, `costePorRuta`, `totales` y `ahorro`. Son funciones sin efectos secundarios, así que se pueden escribir sus tests antes que el resto.

### Paso 12. Evaluación

Crear `src/evaluar-router.ts`:

1. Leer `preguntas_router.json`.
2. Ejecutar las preguntas con `answerQuestion` y con `forzarRuta: RUTA_MAS_CARA`.
3. Calcular con `metricas.ts`.
4. Generar `resultados_router.md` con acierto, matriz, coste por ruta, ahorro y detalle.
5. Vaciar trazas y cerrar el pool.

Añadir `"evaluar": "tsx src/evaluar-router.ts"`. La primera ejecución completa tarda unos 3 minutos y gasta unos 100.000 tokens.

Antes de lanzar la evaluación completa, probar **una sola pregunta `comparative`**, como recomienda el enunciado.

### Paso 13. Tests

Los tests no llaman al modelo ni a la base de datos. Se mockean `openai.js` y `busqueda.js` con `vi.mock`:

| Archivo | Qué comprueba |
|---|---|
| `router.test.ts` | Parseo de la decisión, fallback a factual, que el prompt describe las seis rutas |
| `estrategias.test.ts` | Las seis rutas existen, las rutas sin búsqueda no buscan, el re-ranking tiene más candidatos que topN |
| `rerank.test.ts` | Reordenación, índices inválidos, salida ilegible |
| `pipeline.test.ts` | Rutas sin búsqueda no tocan la base de datos, cada ruta lee su receta, `forzarRuta` no cobra clasificación |
| `metricas.test.ts` | Acierto, matriz, costes y ahorro |

Ejecutar:

```bash
npm test
```

Los tests de `keyword.test.ts` y `corpus.test.ts` pertenecen al laboratorio anterior, pero siguen valiendo porque se reutilizan los mismos archivos.

### Paso 14. Revisar el prompt según la evaluación

Es el paso más importante. Cuando una pregunta no acierta, mirar la `reason` en `resultados_router.md`: casi siempre indica que al prompt le falta una regla o un ejemplo, no que el modelo sea malo.

Repetir el ciclo: evaluar, leer las razones, ajustar el prompt, volver a evaluar. Guardar cada informe (`resultados_router_v1.md`, `resultados_router_v2.md`, `resultados_router.md`) para poder comparar.

---

## 6. La evolución del prompt

### Versión 1: 12/15 (80 %)

El prompt describía cada ruta con un ejemplo, sin decir qué pesa más cuando varias encajan. Fallaron los tres casos frontera:

- **P7 y P11**: el modelo vio un código de producto y eligió `lookup`, ignorando que la primera pregunta compara y la segunda es coloquial.
- **P13**: el modelo razonó que una pregunta general sobre bicicletas "no es de la tienda" y la mandó a `out_of_domain`, en vez de `conversational`.

### Versión 2: 15/15 (100 %)

Se añadieron dos **reglas de prioridad**:

1. Un código, un número o una fecha **no bastan** para `lookup`. Manda la intención: si compara, `comparative`; si es coloquial, `vague`; solo es `lookup` si la pregunta es clara y pide un dato concreto.
2. Las bicicletas y el ciclismo **sí** son del dominio. Una pregunta general sobre ellas es `conversational`. `out_of_domain` queda para temas sin relación con la tienda ni con las bicicletas.

Además se añadieron ejemplos nuevos que no son preguntas del archivo de prueba.

**Advertencia honesta**: las reglas se escribieron mirando esos tres fallos y se midieron con las mismas 15 preguntas. El 100 % es optimista. Para confirmarlo habría que probar con preguntas nuevas.

---

## 7. Resultados (versión 2 del prompt)

Detalle completo en `resultados_router.md`.

**Acierto: 15/15 (100 %)**.

| esperada \ elegida | factual | lookup | comparative | vague | conversational | out_of_domain |
|---|---|---|---|---|---|---|
| factual | 3 | · | · | · | · | · |
| lookup | · | 3 | · | · | · | · |
| comparative | · | · | 2 | · | · | · |
| vague | · | · | · | 3 | · | · |
| conversational | · | · | · | · | 2 | · |
| out_of_domain | · | · | · | · | · | 2 |

**Coste de no usar router** (las 15 preguntas por `comparative`):

| | Tokens totales | de ellos, re-ranking | Latencia total (s) |
|---|---|---|---|
| Con router | 32.808 | 7.220 | 36,9 |
| Sin router | 65.270 | 54.522 | 39,6 |

El router ahorra un **49,7 % de los tokens** y solo un **6,8 % de latencia**. El ahorro está en el re-ranking (84 % de los tokens sin router), no en la espera, porque el clasificador añade una llamada a cada pregunta.

---

## 8. Ejecución

Requisitos: Docker y Node.js.

```bash
npm install
docker compose up -d --wait            # Postgres + pgvector en localhost:5434
npm run indexar                        # solo si la base de datos está vacía
(cd langfuse && docker compose up -d)  # opcional: Langfuse en http://localhost:3001
```

Preparar los `.env`:

- `cp .env.example .env` y rellenar la clave del curso. `LANGFUSE_PUBLIC_KEY` y `LANGFUSE_SECRET_KEY` deben coincidir con los de `langfuse/.env`.
- `cp langfuse/.env.example langfuse/.env` y sustituir cada valor por uno aleatorio (`openssl rand -hex 16`, o `-hex 32` para `ENCRYPTION_KEY`).

Comandos:

```bash
npm run router -- "<pregunta>"   # una pregunta
npm run evaluar                  # las 15 preguntas, con y sin router
npm test                         # tests, sin llamadas al modelo
```

Al terminar: `docker compose down` y `(cd langfuse && docker compose down)`.

---

## 9. Límites y buenas prácticas

- Con 15 preguntas, un solo fallo mueve el acierto 6,7 puntos.
- El acierto mide si se eligió la ruta esperada, no si la respuesta final es buena.
- El modelo del curso como juez de relevancia es muy tajante: en una prueba puntuó con 0 a 18 de 20 candidatos.
- El re-ranking es la ruta más cara: probar primero con una sola pregunta `comparative`.
- No incluir `.env` ni `node_modules` en el entregable, y no mostrar claves en capturas.
- Apagar los contenedores al terminar con `docker compose down`.

---

## 10. Entregable del enunciado

Un `.zip` con:

- El código fuente, `preguntas_router.json`, `compose.yaml` y un README breve con cómo ejecutar el pipeline y la evaluación.
- Un párrafo que explique qué se cambió en el prompt del clasificador tras la primera evaluación (sección 6).
- Los resultados: acierto, matriz de confusión y coste por ruta (sección 7).
